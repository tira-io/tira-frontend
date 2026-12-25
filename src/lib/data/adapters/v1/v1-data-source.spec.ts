import { describe, expect, it, vi } from 'vitest';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { Fetch } from '../../internal/http.ts';
import { fetchAllPages } from './pagination.ts';
import { SOURCE_FEATURES } from '../../features.ts';
import { createV1ApiDataSource } from './v1-data-source.ts';

const task = (id: string, extra: object = {}) => ({
	id,
	name: `Task ${id}`,
	description: 'About it',
	organizer: { id: 'webis', name: 'Webis' },
	website: 'https://webis.de',
	year: '2023-2024',
	type: 'irtask',
	...extra
});

const dataset = (id: string, taskId: string) => ({
	dataset_id: id,
	display_name: id,
	default_task: taskId,
	default_task_name: `Task ${taskId}`,
	is_confidential: false
});

function source(fetch: Fetch, pageSize = 100) {
	return createV1ApiDataSource({ baseUrl: TEST_BASE_URL, fetch, pageSize });
}

/** Serves `items` with the v1 cursor semantics: inclusive cursor, `limit`, 204 when empty. */
function paginated(items: { id?: string; dataset_id?: string }[], url: URL): Response {
	const cursor = url.searchParams.get('cursor');
	const limit = Number(url.searchParams.get('limit'));
	const start = cursor ? items.findIndex((item) => (item.id ?? item.dataset_id) === cursor) : 0;
	const page = items.slice(start, start + limit);
	return page.length > 0 ? json(page) : new Response(null, { status: 204 });
}

describe('v1 API data source', () => {
	it('maps tasks and derives dataset counts from /v1/datasets', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/tasks'
				? json([task('a'), task('b', { type: 'basetask', organizer: null })])
				: json([dataset('a-1', 'a'), dataset('a-2', 'a')])
		);

		expect(await source(fetch).listTasks()).toEqual([
			{
				id: 'a',
				name: 'Task a',
				description: 'About it',
				type: 'ir',
				organizer: { id: 'webis', name: 'Webis' },
				website: 'https://webis.de/',
				year: '2023-2024',
				featured: false,
				datasetCount: 2
			},
			expect.objectContaining({ id: 'b', type: 'standard', organizer: undefined, datasetCount: 0 })
		]);
	});

	it('follows the cursor across pages', async () => {
		const tasks = ['a', 'b', 'c', 'd', 'e'].map((id) => task(id));
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/tasks' ? paginated(tasks, url) : new Response(null, { status: 204 })
		);

		const result = await source(fetch, 2).listTasks();

		expect(result.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd', 'e']);
		expect(fetch.paths().filter((path) => path.startsWith('/v1/tasks'))).toEqual([
			'/v1/tasks?limit=3',
			'/v1/tasks?cursor=c&limit=3',
			'/v1/tasks?cursor=e&limit=3'
		]);
	});

	it('sends no cookies when asked to, e.g. to the public archive', async () => {
		const fetch = fakeFetch(() => new Response(null, { status: 204 }));
		await createV1ApiDataSource({ baseUrl: TEST_BASE_URL, fetch, credentials: 'omit' }).listTasks();
		expect(fetch.requests.length).toBeGreaterThan(0);
		expect(fetch.requests.every((request) => request.credentials === 'omit')).toBe(true);
	});

	it('skips invalid records without breaking the pagination', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const items = [
			dataset('a-1', 'a'),
			{ dataset_id: 'broken', default_task: null },
			dataset('a-2', 'a'),
			dataset('a-3', 'a')
		];
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/datasets' ? paginated(items, url) : json([])
		);

		expect((await source(fetch, 2).listDatasets()).map(({ id }) => id)).toEqual([
			'a-1',
			'a-2',
			'a-3'
		]);
		expect(warn).toHaveBeenCalledOnce();
		warn.mockRestore();
	});

	it('takes an oversized page as the complete list (pagination not implemented yet)', async () => {
		const tasks = ['a', 'b', 'c', 'd', 'e'].map((id) => task(id));
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/tasks' ? json(tasks) : new Response(null, { status: 204 })
		);
		expect(await source(fetch, 2).listTasks()).toHaveLength(5);
	});

	it('gets a task with its dataset count, filtering datasets by task', async () => {
		const fetch = fakeFetch((url) => {
			if (url.pathname === '/v1/tasks/a') return json(task('a'));
			if (url.pathname === '/v1/tasks/missing') {
				return json({ type: 'about:blank', title: 'Not Found', status: 404 }, 404);
			}
			// Like today's backend: ignores the filter and returns all datasets.
			return json([dataset('a-1', 'a'), dataset('b-1', 'b')]);
		});

		expect(await source(fetch).getTask('a')).toMatchObject({ id: 'a', datasetCount: 1 });
		expect(fetch.paths()).toContain('/v1/datasets?filter[taskId]=a&limit=101');
		expect(await source(fetch).getTask('missing')).toBeUndefined();
	});

	it('reads the proposed submission options of a task', async () => {
		const submissionOptions = {
			channels: ['runs'],
			runUpload: 'grouped',
			uploadOnWebsiteOnly: true
		};
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/tasks/a' ? json({ ...task('a'), submissionOptions }) : json([])
		);

		expect((await source(fetch).getTask('a'))?.submissionOptions).toEqual({
			...submissionOptions,
			runFields: []
		});
	});

	it('reports problem+json errors with their detail', async () => {
		const fetch = fakeFetch(() =>
			json({ title: 'Unauthorized', status: 401, detail: 'API key is missing' }, 401)
		);
		await expect(source(fetch).listDatasets()).rejects.toMatchObject({
			kind: 'unauthorized',
			status: 401,
			message: 'GET /v1/datasets: HTTP 401 – API key is missing'
		});
	});

	it('gets a dataset by ID', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/datasets/a-1'
				? json(dataset('a-1', 'a'))
				: json({ title: 'Not Found' }, 404)
		);
		expect(await source(fetch).getDataset('a-1')).toEqual({
			id: 'a-1',
			name: 'a-1',
			task: { id: 'a', name: 'Task a' },
			visibility: 'public',
			irDatasetsIds: [],
			downloads: []
		});
		expect(await source(fetch).getDataset('missing')).toBeUndefined();
	});

	it('counts the lists for statistics that /info does not report', async () => {
		const fetch = fakeFetch((url) => {
			if (url.pathname === '/info') return json({ version: '1.0.0', restApiVersion: 'v1' });
			if (url.pathname === '/v1/tasks') return json([task('a'), task('b')]);
			return json([dataset('a-1', 'a')]);
		});

		expect(await source(fetch).getStatistics()).toEqual({
			taskCount: 2,
			datasetCount: 1,
			publicSystemCount: undefined
		});
		// The datasets are loaded once, although both the task counts and the statistics need them.
		expect(fetch.paths().filter((path) => path.startsWith('/v1/datasets'))).toHaveLength(1);
	});
});

describe('fetchAllPages', () => {
	it('stops when the server keeps returning the same page', async () => {
		const page = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
		await expect(
			fetchAllPages(
				async () => page,
				(item) => item.id,
				2
			)
		).rejects.toMatchObject({
			kind: 'invalid-response'
		});
	});

	it('returns an empty list for an empty first page', async () => {
		expect(
			await fetchAllPages(
				async () => [],
				(item: { id: string }) => item.id
			)
		).toEqual([]);
	});
});

describe('SOURCE_FEATURES.v1', () => {
	it('matches what the adapter provides', async () => {
		const fetch = fakeFetch((url) => {
			if (url.pathname === '/info') return json({ version: '1.0.0' });
			if (url.pathname === '/v1/tasks') return json([task('a', { featured: true })]);
			return json([dataset('a-1', 'a')]);
		});
		const [first] = await source(fetch).listTasks();
		const statistics = await source(fetch).getStatistics();

		expect(SOURCE_FEATURES.v1).toEqual({
			submissionCounts: first.submissionCount !== undefined,
			featuredTasks: first.featured,
			publicSystemCount: statistics.publicSystemCount !== undefined
		});
	});
});

describe('v1 leaderboard', () => {
	it('reads the leaderboard endpoint the merged specification keeps', async () => {
		const fetch = fakeFetch(() =>
			json({
				status: 0,
				context: {
					ev_keys: ['f1'],
					runs: [{ vm_id: 'team', run_id: 'r1', f1: 0.5, published: 1 }]
				}
			})
		);
		const leaderboard = await source(fetch).getLeaderboard('task a', 'dataset/1');

		expect(fetch.paths()).toEqual(['/api/evaluations/task a/dataset/1']);
		expect(fetch.urls[0].pathname).toBe('/api/evaluations/task%20a/dataset%2F1');
		expect(leaderboard.entries.map(({ id, scores }) => [id, scores])).toEqual([
			['team:r1', { f1: 0.5 }]
		]);
	});

	it('maps HTTP errors', async () => {
		const fetch = fakeFetch(() => json({ detail: 'Forbidden' }, 403));
		await expect(source(fetch).getLeaderboard('t', 'd')).rejects.toMatchObject({
			kind: 'forbidden'
		});
	});
});

describe('v1 task datasets', () => {
	it('asks for the datasets of the task and keeps only those', async () => {
		// Like today's backend: ignores the filter and returns all datasets.
		const fetch = fakeFetch(() => json([dataset('a-1', 'a'), dataset('b-1', 'b')]));
		expect(await source(fetch).listTaskDatasets('a')).toEqual([
			{ id: 'a-1', name: 'a-1', visibility: 'public' }
		]);
		expect(fetch.paths()).toEqual(['/v1/datasets?filter[taskId]=a&limit=101']);
	});
});

describe('v1 public systems', () => {
	it('reads the systems endpoints the merged specification keeps', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/systems/all'
				? json([{ team: 'a', name: 'b', type: 'Docker', tasks: ['t'] }])
				: json({ display_name: 'b', team: 'a', task: 't' })
		);
		expect(await source(fetch).listSystems()).toEqual([
			{ team: 'a', name: 'b', kind: 'docker', taskIds: ['t'] }
		]);
		expect(await source(fetch).getSystem('a', 'b')).toMatchObject({ name: 'b', taskId: 't' });
		expect(fetch.paths()).toEqual(['/v1/systems/all', '/v1/systems/a/b']);
	});
});

describe('v1 TIREx components', () => {
	it('reads the proposed catalog format and treats 204 as empty', async () => {
		const fetch = fakeFetch(() =>
			json({ components: [{ id: 'dataset', name: 'Dataset', type: 'dataset', tags: [] }] })
		);
		expect(await source(fetch).listIrComponents()).toEqual([
			expect.objectContaining({ id: 'dataset', name: 'Dataset', children: [] })
		]);
		expect(fetch.paths()).toEqual(['/v1/tirex/components']);

		const empty = fakeFetch(() => new Response(null, { status: 204 }));
		expect(await source(empty).listIrComponents()).toEqual([]);
	});

	it('reads the snippet as plain text and encodes the component ID', async () => {
		const fetch = fakeFetch(
			() => new Response('topics = …', { headers: { 'content-type': 'text/plain' } })
		);
		expect(await source(fetch).getIrComponentSnippet('team/BM25 (x)')).toBe('topics = …');
		expect(fetch.urls[0].pathname).toBe('/v1/tirex/components/team%2FBM25%20(x)/snippet');
	});

	it('has no snippet for an unknown component', async () => {
		const fetch = fakeFetch(() =>
			json({ type: 'about:blank', title: 'Not Found', status: 404 }, 404)
		);
		expect(await source(fetch).getIrComponentSnippet('x')).toBeUndefined();
	});

	it('reports other failures with the problem details', async () => {
		const fetch = fakeFetch(() => json({ title: 'Boom', detail: 'Broken', status: 500 }, 500));
		await expect(source(fetch).getIrComponentSnippet('x')).rejects.toMatchObject({
			kind: 'server'
		});
	});
});
