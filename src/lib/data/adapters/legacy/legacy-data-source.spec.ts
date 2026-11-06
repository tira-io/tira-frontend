import { describe, expect, it, vi } from 'vitest';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { Fetch } from '../../internal/http.ts';
import { SOURCE_FEATURES } from '../../features.ts';
import { createLegacyApiDataSource } from './legacy-data-source.ts';

const LEGACY_TASK = {
	task_id: 'touche-2025',
	task_name: 'Touché 2025',
	task_description: ' Argument retrieval. ',
	organizer: 'Touché',
	organizer_id: 'touche',
	web: 'https://touche.webis.de',
	year: 2025,
	featured: true,
	is_ir_task: true,
	dataset_count: 3,
	software_count: 42,
	require_registration: true
};

const DATASET_V1 = {
	id: 'touche-2025-test',
	dataset_id: 'touche-2025-test',
	display_name: 'Touché 2025 (test)',
	default_task: 'touche-2025',
	default_task_name: 'Touché 2025',
	is_confidential: true,
	is_deprecated: false,
	workflow_configuration: '{}'
};

function source(fetch: Fetch) {
	return createLegacyApiDataSource({ baseUrl: TEST_BASE_URL, fetch });
}

describe('legacy API data source', () => {
	it('maps the task list to the model', async () => {
		const fetch = fakeFetch(() =>
			json({ status: 0, context: { role: 'guest', task_list: [LEGACY_TASK] } })
		);

		expect(await source(fetch).listTasks()).toEqual([
			{
				id: 'touche-2025',
				name: 'Touché 2025',
				description: 'Argument retrieval.',
				type: 'ir',
				organizer: { id: 'touche', name: 'Touché' },
				website: 'https://touche.webis.de/',
				year: '2025',
				featured: true,
				datasetCount: 3,
				submissionCount: 42
			}
		]);
		expect(fetch.paths()).toEqual(['/api/task-list']);
	});

	it('fills defaults for missing optional fields and drops unsafe URLs', async () => {
		const fetch = fakeFetch(() =>
			json({
				status: '0',
				context: { task_list: [{ task_id: 't', task_name: 'T', web: 'javascript:alert(1)' }] }
			})
		);
		const [task] = await source(fetch).listTasks();
		expect(task).toEqual({
			id: 't',
			name: 'T',
			description: '',
			type: 'standard',
			featured: false
		});
	});

	it('reports an envelope error that comes with HTTP 200', async () => {
		const fetch = fakeFetch(() => json({ status: 1, message: 'Database unavailable' }));
		await expect(source(fetch).listTasks()).rejects.toMatchObject({
			kind: 'server',
			message: 'GET /api/task-list: Database unavailable'
		});
	});

	it('skips malformed tasks in the list and warns with their path', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetch = fakeFetch(() =>
			json({ status: 0, context: { task_list: [{ task_id: 1 }, LEGACY_TASK] } })
		);

		expect((await source(fetch).listTasks()).map(({ id }) => id)).toEqual(['touche-2025']);
		expect(warn).toHaveBeenCalledWith(
			'GET /api/task-list.context.task_list[0].task_id: expected a string, got number 1 - skipped this record'
		);
		warn.mockRestore();
	});

	it('skips a dataset without ID (seen on a devcontainer database)', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const broken = { id: '', dataset_id: '', display_name: '', default_task: null };
		const fetch = fakeFetch(() => json([broken, DATASET_V1]));

		expect((await source(fetch).listDatasets()).map(({ id }) => id)).toEqual(['touche-2025-test']);
		expect(warn).toHaveBeenCalledWith(
			'GET /v1/datasets/all[0]: the dataset has no ID - skipped this record'
		);
		warn.mockRestore();
	});

	it('still fails if a single task is malformed', async () => {
		const fetch = fakeFetch(() => json({ status: 0, context: { task: { task_id: 1 } } }));
		await expect(source(fetch).getTask('x')).rejects.toMatchObject({ kind: 'invalid-response' });
	});

	it('gets a task, and treats status 1 without a task as not found', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/api/task/touche-2025'
				? json({ status: 0, context: { task: LEGACY_TASK, datasets: [] } })
				: json({ status: 1, message: 'Task does not exist' })
		);
		expect(await source(fetch).getTask('touche-2025')).toMatchObject({ id: 'touche-2025' });
		expect(await source(fetch).getTask('missing')).toBeUndefined();
	});

	it('maps HTTP 405 to forbidden', async () => {
		const fetch = fakeFetch(() => new Response(null, { status: 405 }));
		await expect(source(fetch).getTask('x')).rejects.toMatchObject({ kind: 'forbidden' });
	});

	it('lists datasets without deprecated ones', async () => {
		const fetch = fakeFetch(() =>
			json([DATASET_V1, { ...DATASET_V1, dataset_id: 'old', is_deprecated: true }])
		);
		expect(await source(fetch).listDatasets()).toEqual([
			{
				id: 'touche-2025-test',
				name: 'Touché 2025 (test)',
				task: { id: 'touche-2025', name: 'Touché 2025' },
				visibility: 'confidential'
			}
		]);
		expect(fetch.paths()).toEqual(['/v1/datasets/all']);
	});

	it('gets a dataset, and maps the DRF 404 to undefined', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/v1/datasets/view/touche-2025-test'
				? json(DATASET_V1)
				: json({ detail: 'Not found.' }, 404)
		);
		expect(await source(fetch).getDataset('touche-2025-test')).toMatchObject({
			visibility: 'confidential'
		});
		expect(await source(fetch).getDataset('missing')).toBeUndefined();
	});

	it('reads the statistics from /info', async () => {
		const fetch = fakeFetch(() =>
			json({ version: '0.0.1', publicSystemCount: 10, datasetCount: 20, taskCount: 30 })
		);
		expect(await source(fetch).getStatistics()).toEqual({
			taskCount: 30,
			datasetCount: 20,
			publicSystemCount: 10
		});
		expect(fetch.paths()).toEqual(['/info']);
	});
});

describe('SOURCE_FEATURES.legacy', () => {
	it('matches what the adapter provides', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/info'
				? json({ publicSystemCount: 1, datasetCount: 1, taskCount: 1 })
				: json({ status: 0, context: { task_list: [LEGACY_TASK] } })
		);
		const [task] = await source(fetch).listTasks();
		const statistics = await source(fetch).getStatistics();

		expect(SOURCE_FEATURES.legacy).toEqual({
			submissionCounts: task.submissionCount !== undefined,
			featuredTasks: task.featured,
			publicSystemCount: statistics.publicSystemCount !== undefined
		});
	});
});
