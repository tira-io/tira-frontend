import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, json } from './internal/testing.ts';
import { GUEST, type Viewer } from './session-service.ts';

const LIVE = 'https://live.test';
const ARCHIVE = 'https://archive.test';

const USER: Viewer = {
	kind: 'user',
	username: 'jo',
	admin: false,
	teams: [],
	organizerOf: []
};

const { session } = vi.hoisted(() => ({
	session: { viewer: undefined as Viewer | undefined, refresh: vi.fn<() => Promise<Viewer>>() }
}));
vi.mock('#lib/session/session.svelte.ts', () => ({ session }));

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
		TIRA_API_URL: LIVE,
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

beforeEach(() => {
	storage.clear();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => storage.get(key) ?? null,
		setItem: (key: string, value: string) => void storage.set(key, value),
		removeItem: (key: string) => void storage.delete(key)
	});
	session.viewer = undefined;
	session.refresh.mockReset().mockImplementation(async () => (session.viewer = GUEST));
});

describe('the archive for visitors who are not signed in', () => {
	it('is read by a returning user whose session check says guest, without cookies', async () => {
		storage.set('tira-signed-in', '1');
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(session.refresh).toHaveBeenCalledOnce();
		expect(fetch.requests).toHaveLength(1);
		expect(fetch.urls[0].origin).toBe(ARCHIVE);
		expect(fetch.requests[0].credentials).toBe('omit');
	});

	it('is not read by a signed-in user, who keeps the session', async () => {
		session.viewer = USER;
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(session.refresh).not.toHaveBeenCalled();
		expect(fetch.urls[0].origin).toBe(LIVE);
		expect(fetch.requests[0].credentials).toBe('include');
	});

	it('is chosen by the answer of the session check for a returning user', async () => {
		storage.set('tira-signed-in', '1');
		session.refresh.mockImplementation(async () => (session.viewer = USER));
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(fetch.urls[0].origin).toBe(LIVE);
	});

	it('does not wait for the session check of a browser that never saw a signed-in user', async () => {
		session.refresh.mockImplementation(() => new Promise<Viewer>(() => {}));
		const { getDataSource, dataWasReadFromArchive } = await dataLayer();
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(fetch.urls[0].origin).toBe(ARCHIVE);
		expect(dataWasReadFromArchive()).toBe(true);
	});

	it('remembers whether somebody was signed in', async () => {
		const { rememberSignedIn } = await dataLayer();
		rememberSignedIn(true);
		expect(storage.has('tira-signed-in')).toBe(true);
		rememberSignedIn(false);
		expect(storage.has('tira-signed-in')).toBe(false);
	});

	it('does not wait long for a session check that hangs, and reports what it read', async () => {
		storage.set('tira-signed-in', '1');
		vi.useFakeTimers();
		try {
			session.refresh.mockImplementation(() => new Promise<Viewer>(() => {}));
			const { getDataSource, dataWasReadFromArchive } = await dataLayer();
			expect(dataWasReadFromArchive()).toBeUndefined();
			const fetch = fakeFetch(tasks);

			const source = getDataSource(fetch);
			await vi.advanceTimersByTimeAsync(3000);
			await (await source).listTasks();

			expect(fetch.urls[0].origin).toBe(ARCHIVE);
			expect(dataWasReadFromArchive()).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it('follows the viewer when somebody signs in or out', async () => {
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(tasks);

		session.viewer = GUEST;
		await (await getDataSource(fetch)).listTasks();
		session.viewer = USER;
		await (await getDataSource(fetch)).listTasks();
		session.viewer = GUEST;
		await (await getDataSource(fetch)).listTasks();

		expect(fetch.urls.map((url) => url.origin)).toEqual([ARCHIVE, LIVE, ARCHIVE]);
	});

	it.each([
		['no archive is configured', { TIRA_ARCHIVE_URL: '' }],
		['the page is not in a browser', { browser: false }]
	])('is not used if %s, and then nobody is asked who is signed in', async (_, settings) => {
		const { getDataSource, archiveEnabled } = await dataLayer(settings);
		const fetch = fakeFetch(tasks);

		await (await getDataSource(fetch)).listTasks();

		expect(archiveEnabled).toBe('browser' in settings && settings.browser === false);
		expect(session.refresh).not.toHaveBeenCalled();
		expect(fetch.urls[0].origin).toBe(LIVE);
		expect(fetch.requests[0].credentials).toBe('include');
	});

	it('is ignored by the file source', async () => {
		const { archiveEnabled } = await dataLayer({ TIRA_DATA_SOURCE: 'file' });
		expect(archiveEnabled).toBe(false);
	});

	it('is read through the v1 API as well', async () => {
		const { getDataSource } = await dataLayer({ TIRA_DATA_SOURCE: 'v1' });
		const fetch = fakeFetch(() => new Response(null, { status: 204 }));
		session.viewer = GUEST;

		await (await getDataSource(fetch)).listTasks();

		expect(fetch.urls[0].origin).toBe(ARCHIVE);
		expect(fetch.requests[0].credentials).toBe('omit');
	});
});

describe('the list of systems', () => {
	const systems = () =>
		json([{ team: 'a', name: 'b', type: 'Docker', tasks: ['t'], verified_outputs: {} }]);

	it('is kept for the same backend, but not shared between the archive and the live system', async () => {
		const { getDataSource } = await dataLayer();
		const fetch = fakeFetch(systems);

		session.viewer = GUEST;
		await (await getDataSource(fetch)).listSystems();
		await (await getDataSource(fetch)).listSystems();
		expect(fetch.urls.map((url) => url.origin)).toEqual([ARCHIVE]);

		session.viewer = USER;
		await (await getDataSource(fetch)).listSystems();
		expect(fetch.urls.map((url) => url.origin)).toEqual([ARCHIVE, LIVE]);
	});
});

describe('the search', () => {
	const search = async (
		settings: Settings,
		viewer: Viewer,
		fetch: ReturnType<typeof fakeFetch>
	) => {
		session.viewer = viewer;
		vi.stubGlobal('fetch', fetch);
		const { getSearchService } = await dataLayer(settings);
		const service = await getSearchService();
		await service.search('touché', { kinds: ['task'] }).task;
		return service;
	};

	it('looks through the lists of the archive for a guest, without cookies', async () => {
		const fetch = fakeFetch(tasks);
		await search({}, GUEST, fetch);

		expect(fetch.urls.length).toBeGreaterThan(0);
		expect(new Set(fetch.urls.map((url) => url.origin))).toEqual(new Set([ARCHIVE]));
		expect(new Set(fetch.requests.map((request) => request.credentials))).toEqual(
			new Set(['omit'])
		);
	});

	it('looks through the lists of the live system for a signed-in user', async () => {
		const fetch = fakeFetch(tasks);
		await search({}, USER, fetch);

		expect(new Set(fetch.urls.map((url) => url.origin))).toEqual(new Set([LIVE]));
	});

	const none = { total: 0, items: [] };

	it('does not ask the archive for the search of the v1 API, which it only has when signed in', async () => {
		const guest = fakeFetch(() => new Response(null, { status: 204 }));
		await search({ TIRA_DATA_SOURCE: 'v1' }, GUEST, guest);
		expect(guest.paths().some((path) => path.startsWith('/v1/search'))).toBe(false);
		expect(new Set(guest.urls.map((url) => url.origin))).toEqual(new Set([ARCHIVE]));

		const user = fakeFetch((url) =>
			url.pathname === '/v1/search'
				? json({ results: { tasks: none, systems: none, datasets: none } })
				: new Response(null, { status: 204 })
		);
		await search({ TIRA_DATA_SOURCE: 'v1' }, USER, user);
		expect(user.paths().some((path) => path.startsWith('/v1/search'))).toBe(true);
		expect(new Set(user.urls.map((url) => url.origin))).toEqual(new Set([LIVE]));
	});

	it('is a different one after signing in', async () => {
		const fetch = fakeFetch(tasks);
		session.viewer = GUEST;
		vi.stubGlobal('fetch', fetch);
		const { getSearchService } = await dataLayer();

		const asGuest = await getSearchService();
		expect(await getSearchService()).toBe(asGuest);
		session.viewer = USER;
		expect(await getSearchService()).not.toBe(asGuest);
	});
});
