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
		// The list depends on the viewer (`role`), so the session cookie goes along.
		expect(fetch.requests[0]?.credentials).toBe('include');
	});

	it('sends no cookies when asked to, e.g. to the public archive', async () => {
		const fetch = fakeFetch(() => json({ status: 0, context: { role: 'guest', task_list: [] } }));
		await createLegacyApiDataSource({
			baseUrl: TEST_BASE_URL,
			fetch,
			credentials: 'omit'
		}).listTasks();
		expect(fetch.requests[0]?.credentials).toBe('omit');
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

	it('reads how the organizers accept submissions, and survives a mistake there', async () => {
		const respond = (settings: Record<string, unknown>) =>
			source(
				fakeFetch(() =>
					json({ status: 0, context: { task: { ...LEGACY_TASK, ...settings }, datasets: [] } })
				)
			).getTask('touche-2025');

		expect(
			(await respond({ submission_tabs: ['code-submission'] }))?.submissionOptions
		).toMatchObject({ channels: ['code'] });
		expect(await respond({ submission_tabs: { a: 1 }, upload_form_fields: 7 })).toMatchObject({
			id: 'touche-2025',
			submissionOptions: undefined
		});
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
				visibility: 'confidential',
				irDatasetsIds: [],
				downloads: []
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

describe('dataset details', () => {
	// Shape of `/v1/datasets/all` on www.tira.io (November 2026), shortened.
	const LIVE = {
		...DATASET_V1,
		description: '<p>A spot check of <a href="https://touche.webis.de">Touché</a> &amp; more.</p>',
		ir_datasets_id: 'argsme/2020-04-01/touche-2020-task-1',
		chatnoir_id: 'cw09',
		mirrors: {
			truths: { Zenodo: 'https://zenodo.org/records/1/files/labels.jsonl?download=1' },
			inputs: {
				Zenodo: 'https://zenodo.org/records/1/files/inputs.jsonl?download=1',
				Evil: 'javascript:alert(1)'
			},
			'inputs-md5_sum': '57b58f8e4392dce1d7016d4343b5fa29',
			'inputs-rename_to': 'inputs.jsonl'
		},
		file_listing: [
			{
				title: '$inputDir',
				children: [
					{ title: 'inputs.jsonl (size: 40649; md5sum: 57b5)', size: 40649, md5sum: '57b5' },
					{
						title: 'docs',
						children: [
							{ title: 'a.pdf (size: 3; md5sum: x)', size: 3, md5sum: 'x' },
							{ title: '...' }
						]
					}
				]
			},
			{ title: '$inputDataset' }
		]
	};

	it('reads description, links, downloads and the file tree', async () => {
		const [dataset] = await source(fakeFetch(() => json([LIVE]))).listDatasets();

		expect(dataset.description).toEqual([
			[
				{ text: 'A spot check of ' },
				{ text: 'Touché', href: 'https://touche.webis.de/' },
				{ text: ' & more.' }
			]
		]);
		expect(dataset.irDatasetsIds).toEqual(['argsme/2020-04-01/touche-2020-task-1']);
		expect(dataset.chatnoirIndex).toBe('cw09');
		expect(dataset.downloads).toEqual([
			{
				part: 'inputs',
				source: 'Zenodo',
				url: 'https://zenodo.org/records/1/files/inputs.jsonl?download=1',
				fileName: 'inputs.jsonl',
				md5: '57b58f8e4392dce1d7016d4343b5fa29'
			},
			{
				part: 'truths',
				source: 'Zenodo',
				url: 'https://zenodo.org/records/1/files/labels.jsonl?download=1'
			}
		]);
		expect(dataset.files).toEqual([
			{
				kind: 'directory',
				name: '$inputDir',
				truncated: false,
				children: [
					{ kind: 'file', name: 'inputs.jsonl', size: 40649, md5: '57b5' },
					{
						kind: 'directory',
						name: 'docs',
						truncated: true,
						children: [{ kind: 'file', name: 'a.pdf', size: 3, md5: 'x' }]
					}
				]
			},
			{ kind: 'directory', name: '$inputDataset', truncated: false, children: [] }
		]);
	});

	it('keeps a dataset whose details have an unexpected shape', async () => {
		const odd = { ...DATASET_V1, mirrors: 'none', file_listing: { title: 'x' }, ir_datasets_id: 7 };
		const [dataset] = await source(fakeFetch(() => json([odd]))).listDatasets();

		expect(dataset).toMatchObject({ id: 'touche-2025-test', downloads: [], irDatasetsIds: [] });
		expect(dataset.files).toBeUndefined();
	});
});

describe('leaderboard', () => {
	// Shape of `/api/evaluations/{task}/{dataset}` on www.tira.io (November 2026), shortened.
	const LEADERBOARD = {
		status: 0,
		context: {
			ev_keys: ['nDCG@10', 'RR', 'runtime'],
			table_headers: [
				{ title: 'Team', key: 'vm_id' },
				{ title: 'nDCG@10', key: 'nDCG@10' },
				{ title: 'Reciprocal rank', key: 'RR' }
			],
			table_sort_by: [{ key: 'nDCG@10', order: 'desc' }],
			runs: [
				{
					vm_id: 'tira-ir-starter',
					input_software_name: 'DFIC (tira-ir-starter-pyterrier)',
					run_id: '2023-02-09-18-04-17',
					published: 1,
					blinded: 0,
					is_upload: false,
					review_state: 'valid',
					owned_by_user: false,
					link_to_team: 'https://www.tira.io/g/tira_vm_tira-ir-starter',
					link_run_download: '/task/ir-benchmarks/user/x/download/run.zip',
					link_serp: '/serp/ir-benchmarks/user/x/10/run',
					link_code: null,
					'nDCG@10': 0.431,
					RR: '',
					runtime: '12'
				},
				{
					vm_id: 'mine',
					input_software_name: '',
					run_id: '2024-01-01-00-00-00',
					published: 0,
					blinded: 1,
					is_upload: true,
					review_state: 'no-review',
					owned_by_user: true,
					'nDCG@10': 0.2
				},
				{ run_id: 'no-team' }
			]
		}
	};

	it('maps measures, runs, flags, scores and links', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetch = fakeFetch(() => json(LEADERBOARD));
		const leaderboard = await source(fetch).getLeaderboard('ir-benchmarks', 'argsme');

		expect(fetch.paths()).toEqual(['/api/evaluations/ir-benchmarks/argsme']);
		expect(leaderboard.measures).toEqual([
			{ key: 'nDCG@10', label: 'nDCG@10', better: 'higher' },
			{ key: 'RR', label: 'Reciprocal rank', better: 'higher' },
			{ key: 'runtime', label: 'runtime', better: 'lower' }
		]);
		expect(leaderboard.defaultSort).toEqual({ measure: 'nDCG@10', direction: 'desc' });
		expect(leaderboard.entries).toEqual([
			{
				id: 'tira-ir-starter:2023-02-09-18-04-17',
				runId: '2023-02-09-18-04-17',
				team: {
					id: 'tira-ir-starter',
					name: 'tira-ir-starter',
					url: 'https://forum.tira.io/g/tira_vm_tira-ir-starter'
				},
				approach: 'DFIC (tira-ir-starter-pyterrier)',
				submission: 'software',
				review: 'valid',
				published: true,
				blinded: false,
				ownedByViewer: false,
				// An empty score is no score; a numeric string is a score.
				scores: { 'nDCG@10': 0.431, runtime: 12 },
				// Backend paths are resolved against the API base URL.
				links: {
					download: `${TEST_BASE_URL}/task/ir-benchmarks/user/x/download/run.zip`,
					serp: `${TEST_BASE_URL}/serp/ir-benchmarks/user/x/10/run`
				}
			},
			expect.objectContaining({
				id: 'mine:2024-01-01-00-00-00',
				approach: undefined,
				submission: 'upload',
				review: 'unreviewed',
				published: false,
				blinded: true,
				ownedByViewer: true
			})
		]);
		// The run without team is skipped with a warning.
		expect(warn).toHaveBeenCalledOnce();
		warn.mockRestore();
	});

	it('reports an envelope error', async () => {
		const fetch = fakeFetch(() => json({ status: 1, message: 'Dataset not found' }));
		await expect(source(fetch).getLeaderboard('t', 'd')).rejects.toMatchObject({
			kind: 'server',
			message: expect.stringContaining('Dataset not found')
		});
	});

	it('reads task and datasets from one E7 request, without the dataset catalog', async () => {
		const fetch = fakeFetch(() =>
			json({
				status: 0,
				context: {
					task: LEGACY_TASK,
					// As on www.tira.io: ID and name only, ordered by name.
					datasets: [
						{ dataset_id: 'pan16-test-a', display_name: 'pan16-test-a' },
						{ dataset_id: 'pan16-training-a' }
					]
				}
			})
		);
		const tira = source(fetch);

		const [task, datasets] = await Promise.all([
			tira.getTask('touche-2025'),
			tira.listTaskDatasets('touche-2025')
		]);

		expect(task?.id).toBe('touche-2025');
		expect(datasets).toEqual([
			{ id: 'pan16-test-a', name: 'pan16-test-a' },
			{ id: 'pan16-training-a', name: 'pan16-training-a' }
		]);
		expect(fetch.paths()).toEqual(['/api/task/touche-2025']);
	});

	it('has no datasets for a task that does not exist', async () => {
		const fetch = fakeFetch(() => json({ status: 1, message: 'Task does not exist' }));
		expect(await source(fetch).listTaskDatasets('missing')).toEqual([]);
	});
});

describe('public systems', () => {
	const DOCKER_DETAILS = {
		public_image_name: 'docker.io/webis/spoiler:1.0',
		command: 'python run.py --input $inputDataset --output $outputDir',
		display_name: 'chocolate-manager',
		deleted: false,
		description: ' Spoils clickbait. ',
		paper_link: 'javascript:alert(1)',
		ir_re_ranker: false,
		team: 'clark-kent',
		task: 'clickbait-spoiling',
		docker_software_id: 671
	};

	it('maps the list, normalising types and tasks', async () => {
		const fetch = fakeFetch(() =>
			json([
				{ team: 'khonji14', name: 'software1', type: 'VM', tasks: ['authorship-verification'] },
				{ team: 'a', name: 'default upload', type: 'Upload', tasks: ['t', 't', '', 'None', null] },
				{ team: 'b', name: 'c', type: 'Docker', tasks: ['t'], verified_outputs: {} }
			])
		);
		expect(await source(fetch).listSystems()).toEqual([
			{ team: 'khonji14', name: 'software1', kind: 'vm', taskIds: ['authorship-verification'] },
			{ team: 'a', name: 'default upload', kind: 'upload', taskIds: ['t'] },
			{ team: 'b', name: 'c', kind: 'docker', taskIds: ['t'] }
		]);
		expect(fetch.paths()).toEqual(['/v1/systems/all']);
	});

	it('skips systems of an unknown type or without team', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetch = fakeFetch(() =>
			json([
				{ team: 'a', name: 'x', type: 'Kubernetes', tasks: [] },
				{ name: 'y', type: 'VM', tasks: [] },
				{ team: 'a', name: 'z', type: 'VM' }
			])
		);
		expect(await source(fetch).listSystems()).toEqual([
			{ team: 'a', name: 'z', kind: 'vm', taskIds: [] }
		]);
		expect(warn).toHaveBeenCalledTimes(2);
		warn.mockRestore();
	});

	it('gets the details of a Docker system, encoding the names', async () => {
		const fetch = fakeFetch(() => json(DOCKER_DETAILS));
		expect(await source(fetch).getSystem('clark-kent', 'chocolate manager #1')).toEqual({
			team: 'clark-kent',
			name: 'chocolate-manager',
			taskId: 'clickbait-spoiling',
			description: 'Spoils clickbait.',
			image: 'docker.io/webis/spoiler:1.0',
			command: 'python run.py --input $inputDataset --output $outputDir',
			paperUrl: undefined,
			reRanker: false
		});
		expect(fetch.urls[0].pathname).toBe('/v1/systems/clark-kent/chocolate%20manager%20%231');
	});

	it.each([
		['the 404 sent as text/html', () => new Response('{"status": 1}', { status: 404 })],
		['the placeholder of upload systems', () => json({ foo: '1212' })],
		['a deleted system', () => json({ ...DOCKER_DETAILS, deleted: true })]
	])('has no details for %s', async (_, respond) => {
		expect(await source(fakeFetch(respond)).getSystem('a', 'b')).toBeUndefined();
	});

	it('reports a server error', async () => {
		const fetch = fakeFetch(() => json({ failed: 'FAILED' }, 500));
		await expect(source(fetch).getSystem('a', 'b')).rejects.toMatchObject({ kind: 'server' });
	});
});

describe('legacy TIREx components', () => {
	it('loads the catalog once and maps it to the model', async () => {
		const fetch = fakeFetch(() =>
			json({
				status: 0,
				context: {
					role: 'guest',
					tirex_components: [{ identifier: 'retrieval', display_name: 'Retrieval', components: [] }]
				}
			})
		);
		const tira = source(fetch);

		expect(await tira.listIrComponents()).toEqual([
			expect.objectContaining({ id: 'retrieval', name: 'Retrieval', type: 'retrieval' })
		]);
		await tira.listIrComponents();
		expect(fetch.paths()).toEqual(['/api/tirex-components']);
	});

	it('rejects a response without the catalog', async () => {
		const fetch = fakeFetch(() => json({ status: 0, context: {} }));
		await expect(source(fetch).listIrComponents()).rejects.toMatchObject({
			kind: 'invalid-response'
		});
	});

	it('asks for the snippet of a submission, encoding its ID', async () => {
		const fetch = fakeFetch(() => json({ status: 0, context: { snippet: 'run = tira.pt…' } }));

		expect(await source(fetch).getIrComponentSnippet('ir-benchmarks/team/BM25 (x)')).toBe(
			'run = tira.pt…'
		);
		expect(fetch.urls[0].pathname).toBe('/api/tirex-snippet');
		expect(fetch.urls[0].searchParams.get('component')).toBe('ir-benchmarks/team/BM25 (x)');
	});

	it.each([
		['an unknown component (status 1 in HTTP 200)', { status: 1, message: 'not found.' }],
		['an empty snippet', { status: 0, context: { snippet: '' } }]
	])('has no snippet for %s', async (_, body) => {
		expect(await source(fakeFetch(() => json(body))).getIrComponentSnippet('x')).toBeUndefined();
	});
});
