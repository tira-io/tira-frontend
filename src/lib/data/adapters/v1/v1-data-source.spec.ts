import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from '../../data-source.ts';
import { SOURCE_FEATURES } from '../../features.ts';
import type { AccessTokenStore } from '../../internal/access-token.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { Task } from '../../model.ts';
import {
	dataset,
	jsonApi,
	legacySource,
	notFound,
	organization,
	page,
	task,
	tokenStore
} from './testing.ts';
import { createV1ApiDataSource } from './v1-data-source.ts';

const INFO = { version: '0.0.208', publicSystemCount: 2374, datasetCount: 834, taskCount: 102 };

function source(
	fetch: Fetch,
	{
		legacy = legacySource(),
		accessToken = tokenStore()
	}: { legacy?: DataSource; accessToken?: AccessTokenStore } = {}
) {
	return createV1ApiDataSource({ baseUrl: TEST_BASE_URL, fetch, accessToken, legacy });
}

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
	vi.restoreAllMocks();
});

describe('requests to the v1 API', () => {
	it('ask for JSON:API and carry the token, never cookies', async () => {
		const fetch = fakeFetch(() => page([]));
		await source(fetch, { accessToken: tokenStore('t1') }).listTasks();

		const [request] = fetch.requests;
		expect(request.headers.get('accept')).toBe('application/vnd.api+json');
		expect(request.headers.get('authorization')).toBe('Bearer t1');
		expect(request.credentials).toBe('omit');
	});

	it('fail with the message of the API', async () => {
		const fetch = fakeFetch(() =>
			jsonApi({ errors: [{ detail: 'invalid filter[nope]', status: '400', code: 'invalid' }] }, 400)
		);
		await expect(source(fetch).listDatasets()).rejects.toMatchObject({
			kind: 'unexpected-status',
			status: 400,
			message: 'GET /v1/datasets: HTTP 400 – invalid filter[nope]',
			problem: { detail: 'invalid filter[nope]' }
		});
	});
});

describe('lists of the v1 API', () => {
	it('follow the link to the next page, but never to another host', async () => {
		const fetch = fakeFetch((url) =>
			url.searchParams.has('page[offset]')
				? page([task('c')])
				: page([task('a'), task('b')], {
						next: 'include=organizer&page%5Blimit%5D=100&page%5Boffset%5D=100'
					})
		);

		expect((await source(fetch).listTasks()).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
		expect(fetch.paths()).toEqual([
			'/v1/tasks?include=organizer&page[limit]=100',
			'/v1/tasks?include=organizer&page[limit]=100&page[offset]=100'
		]);
		expect(new Set(fetch.urls.map(({ origin }) => origin))).toEqual(new Set([TEST_BASE_URL]));
	});

	it('stop when the API links to a page again', async () => {
		const fetch = fakeFetch(() => page([task('a')], { next: 'page%5Boffset%5D=100' }));
		await expect(source(fetch).listTasks()).rejects.toMatchObject({ kind: 'invalid-response' });
		expect(fetch.requests).toHaveLength(2);
	});

	it('leave out broken records', async () => {
		const fetch = fakeFetch(() =>
			page([
				dataset(null),
				dataset('no-task', {}, null),
				dataset('no-access', { access: 'secret' }),
				dataset('ok')
			])
		);
		expect((await source(fetch).listDatasets()).map(({ id }) => id)).toEqual(['ok']);
		expect(console.warn).toHaveBeenCalledTimes(3);
	});
});

describe('tasks of the v1 API', () => {
	it('come with the name of their organizer', async () => {
		const fetch = fakeFetch(() =>
			page(
				[
					task('a', { featured: true }),
					task('b', { website: '', synopsis: '' }, null),
					task('c', {}, 'unknown')
				],
				{ included: [organization('touche', 'Touché')] }
			)
		);

		expect(await source(fetch).listTasks()).toEqual([
			{
				id: 'a',
				name: 'Task a',
				description: 'About it.',
				type: 'standard',
				organizer: { id: 'touche', name: 'Touché' },
				website: 'https://touche.webis.de/',
				featured: true
			},
			expect.objectContaining({
				id: 'b',
				description: '',
				organizer: undefined,
				website: undefined,
				featured: false
			}),
			expect.objectContaining({ organizer: { id: 'unknown', name: 'unknown' } })
		]);
	});

	const details: Task = {
		id: 'a',
		name: 'Old name',
		description: 'Old text',
		type: 'ir',
		featured: true,
		year: '2025',
		datasetCount: 2,
		submissionCount: 7,
		submissionOptions: {
			channels: ['runs'],
			runUpload: 'grouped',
			runFields: [],
			uploadOnWebsiteOnly: true
		}
	};

	it('get what v1 lacks from the current API, and only that', async () => {
		const fetch = fakeFetch(() =>
			jsonApi({ data: task('a'), included: [organization('touche', 'Touché')] })
		);
		const getTask = vi.fn(async () => details);

		expect(await source(fetch, { legacy: legacySource({ getTask }) }).getTask('a')).toEqual({
			id: 'a',
			name: 'Task a',
			description: 'About it.',
			organizer: { id: 'touche', name: 'Touché' },
			website: 'https://touche.webis.de/',
			featured: false,
			type: 'ir',
			year: '2025',
			datasetCount: 2,
			submissionCount: 7,
			submissionOptions: details.submissionOptions
		});
		expect(fetch.paths()).toEqual(['/v1/tasks/a?include=organizer']);
		expect(getTask).toHaveBeenCalledWith('a');
	});

	it('are complete if the current API does not know the task', async () => {
		const fetch = fakeFetch(() => jsonApi({ data: task('a') }));
		expect(await source(fetch).getTask('a')).toMatchObject({ id: 'a', type: 'standard' });
	});

	it('do not exist if v1 does not know them', async () => {
		const legacy = legacySource({ getTask: async () => details });
		expect(await source(fakeFetch(notFound), { legacy }).getTask('a')).toBeUndefined();
	});

	it('fail with the current API, which knows the closed ways to submit', async () => {
		const legacy = legacySource({ getTask: () => Promise.reject(new Error('down')) });
		const fetch = fakeFetch(() => jsonApi({ data: task('a') }));
		await expect(source(fetch, { legacy }).getTask('a')).rejects.toThrow('down');
	});
});

describe('datasets of the v1 API', () => {
	const document = {
		data: dataset('touche-2020-test', {
			name: 'Touché 2020',
			description: 'The [task](https://touche.webis.de/).',
			access: 'hidden',
			chatnoirIndex: 'cw09',
			irDatasetsIds: ['argsme/2020-04-01/touche-2020-task-1']
		}),
		included: [task('a', { name: 'Touché' })]
	};

	it('are read with the name of their task', async () => {
		const fetch = fakeFetch(() => jsonApi(document));
		expect(await source(fetch).getDataset('touche-2020-test')).toEqual({
			id: 'touche-2020-test',
			name: 'Touché 2020',
			task: { id: 'a', name: 'Touché' },
			visibility: 'hidden',
			description: [
				[{ text: 'The ' }, { text: 'task', href: 'https://touche.webis.de/' }, { text: '.' }]
			],
			irDatasetsIds: ['argsme/2020-04-01/touche-2020-task-1'],
			chatnoirIndex: 'cw09',
			downloads: []
		});
		expect(fetch.paths()).toEqual(['/v1/datasets/touche-2020-test?include=task']);
		expect(await source(fakeFetch(notFound)).getDataset('x')).toBeUndefined();
	});

	it('are filtered by task', async () => {
		const fetch = fakeFetch(() => page([dataset('a-1', { access: 'confidential' })]));
		expect(await source(fetch).listTaskDatasets('a')).toEqual([
			{ id: 'a-1', name: 'Dataset a-1', visibility: 'confidential' }
		]);
		expect(fetch.paths()).toEqual(['/v1/datasets?include=task&filter[task]=a&page[limit]=100']);
	});

	it('are empty for an unknown task, which the API refuses with 400', async () => {
		const fetch = fakeFetch(() =>
			jsonApi({ errors: [{ detail: 'Select a valid choice.', code: 'invalid_choice' }] }, 400)
		);
		expect(await source(fetch).listTaskDatasets('x')).toEqual([]);

		const down = fakeFetch(() => jsonApi({}, 503));
		await expect(source(down).listTaskDatasets('x')).rejects.toMatchObject({ kind: 'server' });
	});
});

describe('the rest of the v1 source', () => {
	it('takes the statistics from /info, without loading the lists', async () => {
		const fetch = fakeFetch(() => json(INFO));
		expect(await source(fetch).getStatistics()).toEqual({
			taskCount: 102,
			datasetCount: 834,
			publicSystemCount: 2374
		});
		expect(fetch.paths()).toEqual(['/info']);
	});

	it('reads what v1 does not have from the current API', async () => {
		const legacy = legacySource({
			getLeaderboard: vi.fn(),
			listSystems: vi.fn(),
			getSystem: vi.fn(),
			listIrComponents: vi.fn(),
			getIrComponentSnippet: vi.fn()
		});
		const { getLeaderboard, listSystems, getSystem, listIrComponents, getIrComponentSnippet } =
			source(
				fakeFetch(() => json({})),
				{ legacy }
			);
		expect({
			getLeaderboard,
			listSystems,
			getSystem,
			listIrComponents,
			getIrComponentSnippet
		}).toEqual({
			getLeaderboard: legacy.getLeaderboard,
			listSystems: legacy.listSystems,
			getSystem: legacy.getSystem,
			listIrComponents: legacy.listIrComponents,
			getIrComponentSnippet: legacy.getIrComponentSnippet
		});
	});
});

describe('SOURCE_FEATURES.v1', () => {
	it('matches what the adapter provides', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/info' ? json(INFO) : page([task('a', { featured: true })])
		);
		const [first] = await source(fetch).listTasks();
		const statistics = await source(fetch).getStatistics();

		expect(SOURCE_FEATURES.v1).toEqual({
			submissionCounts: first.submissionCount !== undefined,
			featuredTasks: first.featured,
			publicSystemCount: statistics.publicSystemCount !== undefined
		});
	});
});
