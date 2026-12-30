import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, json } from './internal/testing.ts';

const V1 = 'https://api.test';
const LIVE = 'https://live.test';
const ARCHIVE = 'https://archive.test';

interface Settings {
	readonly browser?: boolean;
	readonly TIRA_DATA_SOURCE?: string;
	readonly TIRA_ARCHIVE_URL?: string;
}

/** The data layer reads its settings when it is imported, so every test imports it anew. */
async function dataLayer({ browser = true, ...settings }: Settings = {}) {
	vi.resetModules();
	vi.doMock('$app/env', () => ({ browser }));
	vi.doMock('$app/env/public', () => ({
		TIRA_API_URL: V1,
		TIRA_LEGACY_API_URL: LIVE,
		TIRA_ARCHIVE_URL: ARCHIVE,
		TIRA_DATA_SOURCE: 'legacy',
		TIRA_DATA_FILE: 'default.json',
		TIRA_DEV_PROXY: '',
		...settings
	}));
	return import('./index.ts');
}

const tasks = () => json({ status: 0, context: { role: 'guest', task_list: [] } });

const storage = new Map<string, string>();

/** Somebody signs in or out in this browser. */
const signIn = () =>
	storage.set('tira-access-token', JSON.stringify({ value: 't1', expiresAt: Date.now() + 60_000 }));
const signOut = () => storage.clear();

/**
 * Loads the adapters once before the tests. The first import compiles them, which on a computer busy
 * with the other test files takes longer than a test may; the later ones take milliseconds.
 */
beforeAll(async () => {
	for (const TIRA_DATA_SOURCE of ['legacy', 'v1']) {
		const { getDataSource, getSearchService } = await dataLayer({ TIRA_DATA_SOURCE });
		await getDataSource(fakeFetch(tasks));
		await getSearchService();
	}
}, 60_000);

beforeEach(() => {
	storage.clear();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => storage.get(key) ?? null,
		setItem: (key: string, value: string) => void storage.set(key, value),
		removeItem: (key: string) => void storage.delete(key)
	});
});

describe('the archive for visitors who are not signed in', () => {
	it('is read by a guest, without cookies', async () => {
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(fetch.requests).toHaveLength(1);
		expect(fetch.urls[0].origin).toBe(ARCHIVE);
		expect(fetch.requests[0].credentials).toBe('omit');
	});

	it('is not read by a signed-in user, who is known by the token', async () => {
		signIn();
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(fetch.urls[0].origin).toBe(LIVE);
		expect(fetch.requests[0].credentials).toBe('omit');
		expect(fetch.requests[0].headers.get('authorization')).toMatch(/^Bearer /);
	});

	it('tells when somebody signed in or out after the data was loaded', async () => {
		const { getDataSource, isDataOutdated } = await dataLayer();
		expect(isDataOutdated()).toBe(false);

		await getDataSource(fakeFetch(tasks));
		expect(isDataOutdated()).toBe(false);
		signIn();
		expect(isDataOutdated()).toBe(true);

		await getDataSource(fakeFetch(tasks));
		expect(isDataOutdated()).toBe(false);
		signOut();
		expect(isDataOutdated()).toBe(true);
	});

	it('follows the viewer when somebody signs in or out', async () => {
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();
		signIn();
		await (await getDataSource(fetch)).listTasks();
		signOut();
		await (await getDataSource(fetch)).listTasks();

		expect(fetch.urls.map((url) => url.origin)).toEqual([ARCHIVE, LIVE, ARCHIVE]);
	});

	it.each([
		['no archive is configured', { TIRA_ARCHIVE_URL: '' }],
		['the page is not in a browser', { browser: false }]
	])('is not used if %s', async (_, settings) => {
		const { getDataSource, archiveEnabled } = await dataLayer(settings);
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(archiveEnabled).toBe('browser' in settings && settings.browser === false);
		expect(fetch.urls[0].origin).toBe(LIVE);
		// Without a token the visitor is a guest.
		expect(fetch.requests[0].credentials).toBe('omit');
	});

	it('is ignored by the file source', async () => {
		const { archiveEnabled } = await dataLayer({ TIRA_DATA_SOURCE: 'file' });
		expect(archiveEnabled).toBe(false);
	});

	it('is read like the current API with the v1 source too, and v1 only by users', async () => {
		const { getDataSource } = await dataLayer({ TIRA_DATA_SOURCE: 'v1' });
		const archive = fakeFetch(tasks);
		await (await getDataSource(archive)).listTasks();
		expect(archive.urls.map(({ href }) => href)).toEqual([`${ARCHIVE}/api/task-list`]);

		signIn();
		const v1 = fakeFetch(() => json({ data: [] }));
		await (await getDataSource(v1)).listTasks();
		expect(v1.urls[0].origin).toBe(V1);
		expect(v1.requests[0].headers.get('authorization')).toBe('Bearer t1');
		expect(v1.requests[0].credentials).toBe('omit');
	});
});

describe('the list of systems', () => {
	const systems = () =>
		json([{ team: 'a', name: 'b', type: 'Docker', tasks: ['t'], verified_outputs: {} }]);

	it('is kept for the same backend, but not shared between the archive and the live system', async () => {
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(systems);

		await (await getDataSource(fetch)).listSystems();
		await (await getDataSource(fetch)).listSystems();
		expect(fetch.urls.map((url) => url.origin)).toEqual([ARCHIVE]);

		signIn();
		await (await getDataSource(fetch)).listSystems();
		expect(fetch.urls.map((url) => url.origin)).toEqual([ARCHIVE, LIVE]);
	});
});

describe('the search', () => {
	const search = async (fetch: ReturnType<typeof fakeFetch>, settings?: Settings) => {
		vi.stubGlobal('fetch', fetch);
		const { getSearchService } = await dataLayer(settings);
		const service = await getSearchService();
		await service.search('touché', { kinds: ['task'] }).task;
	};

	it('looks through the lists of the archive for a guest, without cookies', async () => {
		const fetch = fakeFetch(tasks);
		await search(fetch);

		expect(fetch.urls.length).toBeGreaterThan(0);
		expect(new Set(fetch.urls.map((url) => url.origin))).toEqual(new Set([ARCHIVE]));
		expect(new Set(fetch.requests.map((request) => request.credentials))).toEqual(
			new Set(['omit'])
		);
	});

	it('looks through the lists of the live system for a signed-in user', async () => {
		const fetch = fakeFetch(tasks);
		signIn();
		await search(fetch);

		expect(new Set(fetch.urls.map((url) => url.origin))).toEqual(new Set([LIVE]));
	});

	it('looks through the lists of the v1 API with the v1 source', async () => {
		const fetch = fakeFetch(() => json({ data: [] }));
		signIn();
		await search(fetch, { TIRA_DATA_SOURCE: 'v1' });

		expect(fetch.urls.map(({ origin, pathname }) => origin + pathname)).toContain(`${V1}/v1/tasks`);
	});

	it('is a different one after signing in', async () => {
		const fetch = fakeFetch(tasks);
		vi.stubGlobal('fetch', fetch);
		const { getSearchService } = await dataLayer();

		const asGuest = await getSearchService();
		expect(await getSearchService()).toBe(asGuest);
		signIn();
		expect(await getSearchService()).not.toBe(asGuest);
	});
});
