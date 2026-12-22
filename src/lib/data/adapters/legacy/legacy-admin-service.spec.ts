import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { DatasetSettings, TaskSettings } from '../../model.ts';
import { createLegacyAdminService } from './legacy-admin-service.ts';

function service(fetch: Fetch) {
	return createLegacyAdminService({ baseUrl: TEST_BASE_URL, fetch });
}

const ok = (context: unknown = {}) => json({ status: 0, context });

/**
 * A backend that hands out the CSRF token `csrf-1` and answers the other paths from `routes`
 * (a response, or a JSON body wrapped in a successful envelope's `context`). Unknown paths are 404.
 */
function backend(routes: Record<string, unknown>) {
	return fakeFetch((url) => {
		if (url.pathname === '/api/role') return json({ status: 0, role: 'admin', csrf: 'csrf-1' });
		if (!(url.pathname in routes)) return new Response('', { status: 404 });
		const route = routes[url.pathname];
		if (route instanceof Response) return route;
		if (typeof route === 'function') return (route as () => Response)();
		return ok(route);
	});
}

/** The requests except the one that loads the CSRF token. */
function apiRequests(fetch: { requests: RecordedRequest[] }): RecordedRequest[] {
	return fetch.requests.filter((request) => request.url.pathname !== '/api/role');
}

function bodyOf(request: RecordedRequest): Record<string, unknown> {
	return JSON.parse(String(request.body)) as Record<string, unknown>;
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

const TASK: TaskSettings = {
	id: 'pan-2025',
	name: ' PAN 2025 ',
	description: ' Authorship ',
	website: ' https://pan.webis.de ',
	organizerId: 'pan',
	type: 'standard',
	featured: true,
	requireRegistration: true,
	requireGroups: false,
	restrictGroups: true,
	allowedTeams: ['team-a', 'team-b'],
	helpCommand: 'run $inputDataset',
	helpText: 'Explains it',
	hideCliUpload: false,
	allowNetworkAccessOnRequest: true,
	irReranking: { image: 'irds:1', command: 'rerank', resource: 'docs' },
	advanced: { uploadFormFields: [{ name: 'f' }] }
};

/** The task as E7 sends it, which the adapter reads before it replaces the task (E61). */
const stored = (task: Record<string, unknown> = {}) => ({
	'/api/task/pan-2025': { task: { task_id: 'pan-2025', ...task } }
});

const DATASET: DatasetSettings = {
	id: 'pan-2025-20250101-test',
	name: ' PAN test ',
	taskId: 'pan-2025',
	split: 'test',
	description: 'The test data',
	confidential: true,
	visibleToParticipants: true,
	leaderboardPublic: false,
	autoUnblindRuns: false,
	autoUnblindEvaluations: true,
	uploadName: ' run.jsonl ',
	format: [],
	formatConfiguration: '',
	truthFormat: ['qrels'],
	truthFormatConfiguration: '  ',
	irDatasetsId: ' msmarco ',
	chatnoirId: '',
	irDatasetsImport: { image: '', command: '', truthCommand: '' },
	evaluator: { kind: 'docker', image: 'eval:1', command: 'evaluate' },
	evaluatorRepositoryId: '42'
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('legacy admin service', () => {
	describe('endpoints', () => {
		it.each([
			[
				'getTaskSettings',
				(s: ReturnType<typeof service>) => s.getTaskSettings('a b'),
				'/api/task/a b'
			],
			['listDatasets', (s: ReturnType<typeof service>) => s.listDatasets('t'), '/api/task/t'],
			[
				'getDatasetSettings',
				(s: ReturnType<typeof service>) => s.getDatasetSettings('d'),
				'/api/dataset/d'
			],
			[
				'listMissingReviews',
				(s: ReturnType<typeof service>) => s.listMissingReviews('t'),
				'/api/count-of-missing-reviews/t'
			],
			[
				'listRegisteredTeams',
				(s: ReturnType<typeof service>) => s.listRegisteredTeams('t'),
				'/api/count-of-team-submissions/t'
			],
			[
				'listTeamSoftware',
				(s: ReturnType<typeof service>) => s.listTeamSoftware('t'),
				'/api/count-of-team-software/t'
			],
			[
				'listSoftwareExecutions',
				(s: ReturnType<typeof service>) => s.listSoftwareExecutions('t'),
				'/api/count-of-team-software-executions/t'
			],
			[
				'listRunningJobs',
				(s: ReturnType<typeof service>) => s.listRunningJobs('t'),
				'/v1/admin/active-jobs/admin/t'
			],
			[
				'listWorkers',
				(s: ReturnType<typeof service>) => s.listWorkers(),
				'/v1/admin/registered-workers/admin'
			],
			[
				'deleteDataset',
				(s: ReturnType<typeof service>) => s.deleteDataset('d'),
				'/tira-admin/delete-dataset/d'
			]
		])('%s sends a GET without CSRF token', async (_, call, path) => {
			const fetch = fakeFetch(() => ok({ task: { task_id: 't' }, dataset: { dataset_id: 'd' } }));

			await call(service(fetch));

			expect(fetch.paths()).toEqual([path]);
			expect(fetch.requests[0].method).toBe('GET');
			expect(fetch.requests[0].headers.has('x-csrftoken')).toBe(false);
			expect(fetch.requests[0].credentials).toBe('include');
		});

		it('posts edits with the CSRF token of the session, loaded once', async () => {
			const fetch = backend({
				...stored(),
				'/tira-admin/edit-task/pan-2025': JSON.stringify({ task_id: 'pan-2025' }),
				[`/tira-admin/edit-dataset/${DATASET.id}`]: {}
			});
			const tira = service(fetch);

			await tira.updateTask(TASK);
			await tira.updateDataset(DATASET);

			expect(fetch.paths()).toEqual([
				'/api/task/pan-2025',
				'/api/role',
				'/tira-admin/edit-task/pan-2025',
				`/tira-admin/edit-dataset/${DATASET.id}`
			]);
			for (const request of apiRequests(fetch).slice(1)) {
				expect(request.method).toBe('POST');
				expect(request.headers.get('x-csrftoken')).toBe('csrf-1');
				expect(request.headers.get('content-type')).toBe('application/json');
				expect(request.credentials).toBe('include');
			}
		});

		it('uploads a dataset part as multipart form data with the CSRF token', async () => {
			const fetch = backend({
				'/tira-admin/upload-dataset/t/d/input': {},
				'/tira-admin/upload-dataset/t/d/truth': {}
			});
			const tira = service(fetch);

			await tira.uploadDatasetFile('t', 'd', 'inputs', new Blob(['inputs']));
			await tira.uploadDatasetFile('t', 'd', 'truths', new Blob(['truths']));

			const [inputs, truths] = apiRequests(fetch);
			expect(inputs.url.pathname).toBe('/tira-admin/upload-dataset/t/d/input');
			expect(truths.url.pathname).toBe('/tira-admin/upload-dataset/t/d/truth');
			expect(inputs.method).toBe('POST');
			expect(inputs.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(inputs.headers.has('content-type')).toBe(false);
			expect(await ((inputs.body as FormData).get('file') as Blob).text()).toBe('inputs');
		});

		it('builds download URLs without a request', () => {
			const fetch = fakeFetch(() => ok());
			const tira = service(fetch);

			expect(tira.getDatasetDownloadUrl({ id: 'd 1-training', split: 'training' }, 'inputs')).toBe(
				`${TEST_BASE_URL}/data-download/training/input-/d%201-training.zip`
			);
			expect(tira.getDatasetDownloadUrl({ id: 'd-test', split: 'test' }, 'truths')).toBe(
				`${TEST_BASE_URL}/data-download/test/input-truth/d-test.zip`
			);
			expect(fetch.urls).toEqual([]);
		});
	});

	describe('task settings', () => {
		it('decodes the task of E7', async () => {
			const fetch = fakeFetch(() =>
				ok({
					task: {
						task_id: 'ir-task',
						task_name: 'IR Task',
						task_description: 'Rank',
						web: 'https://example.org',
						organizer_id: 'webis',
						is_ir_task: true,
						featured: true,
						require_registration: true,
						restrict_groups: true,
						allowed_task_teams: 'team-a team-b\n team-c ',
						command_placeholder: 'run',
						command_description: 'help',
						hide_upload_via_cli: true,
						irds_re_ranking_image: 'img',
						irds_re_ranking_command: 'cmd',
						irds_re_ranking_resource: 'res',
						upload_form_fields: '[{"name":"f"}]',
						submission_tabs: [{ tab: 1 }],
						allowed_hostnames: '',
						task_export_metadata: null,
						export_buttons: 'not json'
					}
				})
			);

			expect(await service(fetch).getTaskSettings('ir-task')).toEqual({
				id: 'ir-task',
				name: 'IR Task',
				description: 'Rank',
				website: 'https://example.org',
				organizerId: 'webis',
				type: 'ir',
				featured: true,
				requireRegistration: true,
				requireGroups: false,
				restrictGroups: true,
				allowedTeams: ['team-a', 'team-b', 'team-c'],
				helpCommand: 'run',
				helpText: 'help',
				hideCliUpload: true,
				allowNetworkAccessOnRequest: false,
				irReranking: { image: 'img', command: 'cmd', resource: 'res' },
				advanced: {
					uploadFormFields: [{ name: 'f' }],
					submissionTabs: [{ tab: 1 }],
					allowedHostnames: undefined,
					taskExportMetadata: undefined,
					exportButtons: 'not json'
				}
			});
		});

		it('fills defaults for a task with only an ID', async () => {
			const fetch = fakeFetch(() => ok({ task: { task_id: 't' } }));

			expect(await service(fetch).getTaskSettings('t')).toMatchObject({
				id: 't',
				name: '',
				organizerId: undefined,
				type: 'standard',
				featured: false,
				allowedTeams: [],
				irReranking: { image: '', command: '', resource: '' }
			});
		});

		it('encodes the task request of E61', async () => {
			const fetch = backend({ ...stored(), '/tira-admin/edit-task/pan-2025': JSON.stringify({}) });

			await service(fetch).updateTask(TASK);

			const body = bodyOf(apiRequests(fetch)[1]);
			expect(body).toMatchObject({
				task_id: 'pan-2025',
				name: 'PAN 2025',
				description: 'Authorship',
				website: 'https://pan.webis.de',
				organizer: 'pan',
				featured: true,
				require_registration: true,
				require_groups: false,
				restrict_groups: true,
				help_command: 'run $inputDataset',
				help_text: 'Explains it',
				hide_upload_via_cli: false,
				allow_network_access_on_request: true,
				// IR settings are cleared for a task that is not an IR task.
				is_information_retrieval_task: false,
				irds_re_ranking_image: '',
				irds_re_ranking_command: '',
				irds_re_ranking_resource: '',
				upload_form_fields: [{ name: 'f' }],
				submission_tabs: null,
				export_buttons: null
			});
			expect(body.task_teams).toMatch(/^team-a\s+team-b$/);
		});

		it('keeps the teams registered for an open task, also those who came while it was edited', async () => {
			const fetch = backend({
				...stored({ restrict_groups: false, allowed_task_teams: 'team-a\nteam-new' }),
				'/tira-admin/edit-task/pan-2025': JSON.stringify({})
			});

			await service(fetch).updateTask({ ...TASK, restrictGroups: false, allowedTeams: ['team-a'] });

			expect(bodyOf(apiRequests(fetch)[1]).task_teams).toBe('team-a\nteam-new');
		});

		it('sends the aggregated results back, which the backend would erase otherwise', async () => {
			const results = [{ title: 'Overall', lines: [{ team: 'a' }] }];
			const fetch = backend({
				...stored({ aggregated_results: results }),
				'/tira-admin/edit-task/pan-2025': JSON.stringify({})
			});

			await service(fetch).updateTask(TASK);

			expect(bodyOf(apiRequests(fetch)[1]).aggregated_results).toEqual(results);
		});

		it('changes nothing if the stored task cannot be read', async () => {
			const fetch = backend({
				'/api/task/pan-2025': new Response('', { status: 502 }),
				'/tira-admin/edit-task/pan-2025': JSON.stringify({})
			});

			await rejection(service(fetch).updateTask(TASK));

			expect(fetch.paths()).not.toContain('/tira-admin/edit-task/pan-2025');
		});

		it('sends the IR settings of an IR task', async () => {
			const fetch = backend({
				...stored(),
				'/tira-admin/edit-task/pan-2025': JSON.stringify({})
			});

			await service(fetch).updateTask({ ...TASK, type: 'ir' });

			expect(bodyOf(apiRequests(fetch)[1])).toMatchObject({
				is_information_retrieval_task: true,
				irds_re_ranking_image: 'irds:1',
				irds_re_ranking_command: 'rerank',
				irds_re_ranking_resource: 'docs'
			});
		});

		it('rejects an update without organizer before sending it', async () => {
			const fetch = backend({});

			const error = await rejection(service(fetch).updateTask({ ...TASK, organizerId: undefined }));

			expect(error.kind).toBe('invalid-data');
			expect(fetch.urls).toEqual([]);
		});

		it('creates a task and resolves to the ID in the JSON string of context', async () => {
			const fetch = backend({
				'/tira-admin/pan/create-task': JSON.stringify({ task_id: 'pan-2025-renamed' })
			});

			expect(await service(fetch).createTask('pan', TASK)).toBe('pan-2025-renamed');
			const [create] = apiRequests(fetch);
			expect(apiRequests(fetch)).toHaveLength(1);
			expect(create.method).toBe('POST');
			expect(create.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(bodyOf(create)).toMatchObject({ task_id: 'pan-2025', organizer: 'pan' });
		});

		it('falls back to the requested ID if context names none', async () => {
			const fetch = backend({ '/tira-admin/pan/create-task': 'not json' });

			expect(await service(fetch).createTask('pan', TASK)).toBe('pan-2025');
		});

		it('applies the IR settings of a new IR task with a second request', async () => {
			const fetch = backend({
				'/tira-admin/pan/create-task': JSON.stringify({ task_id: 'new-id' }),
				'/api/task/new-id': { task: { task_id: 'new-id' } },
				'/tira-admin/edit-task/new-id': JSON.stringify({ task_id: 'new-id' })
			});

			expect(
				await service(fetch).createTask('pan', { ...TASK, type: 'ir', organizerId: undefined })
			).toBe('new-id');

			const [create, , edit] = apiRequests(fetch);
			expect(create.url.pathname).toBe('/tira-admin/pan/create-task');
			expect(edit.url.pathname).toBe('/tira-admin/edit-task/new-id');
			expect(edit.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(bodyOf(edit)).toMatchObject({
				task_id: 'new-id',
				organizer: 'pan',
				is_information_retrieval_task: true,
				irds_re_ranking_image: 'irds:1'
			});
		});

		it('says the task exists if applying its IR settings fails', async () => {
			const fetch = backend({
				'/tira-admin/pan/create-task': JSON.stringify({ task_id: 'new-id' }),
				'/api/task/new-id': { task: { task_id: 'new-id' } },
				'/tira-admin/edit-task/new-id': new Response('', { status: 405 })
			});

			const error = await rejection(service(fetch).createTask('pan', { ...TASK, type: 'ir' }));

			expect(error.kind).toBe('forbidden');
			expect(error.message).toContain('The task new-id was created, but saving its IR settings');
		});

		it.each([1, '1'])('rejects if E60/E61 report status %o', async (status) => {
			const fetch = backend({
				...stored(),
				'/tira-admin/pan/create-task': json({ status, message: 'task exists' }),
				'/tira-admin/edit-task/pan-2025': json({ status, message: 'no such task' })
			});
			const tira = service(fetch);

			const create = await rejection(tira.createTask('pan', TASK));
			const update = await rejection(tira.updateTask(TASK));

			expect(create.kind).toBe('server');
			expect(create.message).toContain('task exists');
			expect(update.kind).toBe('server');
			expect(update.message).toContain('no such task');
		});
	});

	describe('dataset settings', () => {
		it('decodes the dataset and evaluator of E17', async () => {
			const fetch = fakeFetch(() =>
				ok({
					dataset: {
						dataset_id: 'd-20250101-training',
						display_name: 'D',
						task: 't',
						description: '<p>x</p>',
						is_confidential: false,
						is_visible_to_participants: false,
						leaderboard_is_public: true,
						auto_unblind_runs: true,
						default_upload_name: 'run.txt',
						format: '["run.txt", ""]',
						format_configuration: '{}',
						truth_format: 'qrels',
						truth_format_configuration: { k: 1 },
						ir_datasets_id: 'msmarco',
						irds_docker_image: 'irds',
						irds_import_command: 'import',
						irds_import_truth_command: 'import-truth',
						file_listing: ['inputs.jsonl']
					},
					evaluator: {
						git_runner_image: ' eval:2 ',
						git_runner_command: 'go',
						git_repository_id: 17
					}
				})
			);

			expect(await service(fetch).getDatasetSettings('d-20250101-training')).toEqual({
				id: 'd-20250101-training',
				name: 'D',
				taskId: 't',
				split: 'training',
				description: '<p>x</p>',
				confidential: false,
				visibleToParticipants: false,
				leaderboardPublic: true,
				autoUnblindRuns: true,
				autoUnblindEvaluations: false,
				uploadName: 'run.txt',
				format: ['run.txt'],
				formatConfiguration: '',
				truthFormat: ['qrels'],
				truthFormatConfiguration: JSON.stringify({ k: 1 }, null, 2),
				irDatasetsId: 'msmarco',
				chatnoirId: '',
				irDatasetsImport: { image: 'irds', command: 'import', truthCommand: 'import-truth' },
				evaluator: { kind: 'docker', image: 'eval:2', command: 'go' },
				evaluatorRepositoryId: '17',
				hasData: true
			});
		});

		it('fills defaults for a dataset with only an ID', async () => {
			const fetch = fakeFetch(() => ok({ dataset: { dataset_id: 'd-test' } }));

			expect(await service(fetch).getDatasetSettings('d-test')).toMatchObject({
				name: 'd-test',
				split: 'test',
				confidential: true,
				visibleToParticipants: true,
				leaderboardPublic: false,
				evaluator: { kind: 'none' },
				evaluatorRepositoryId: undefined,
				hasData: undefined
			});
		});

		it.each([
			['eval-5', 'retrieval'],
			['eval-6', 'classification'],
			['eval-7', 'generation']
		])('decodes the trusted evaluator %s', async (type, evaluator) => {
			const fetch = fakeFetch(() =>
				ok({
					dataset: {
						dataset_id: 'd-test',
						evaluation_type: type,
						trusted_measures: ['ndcg@10', 'map'],
						additional_args: '{"a":1}'
					},
					evaluator: { git_runner_image: 'ignored', git_repository_id: '5' }
				})
			);

			expect(await service(fetch).getDatasetSettings('d-test')).toMatchObject({
				evaluator: {
					kind: 'trusted',
					evaluator,
					measures: ['ndcg@10', 'map'],
					additionalArgs: JSON.stringify({ a: 1 }, null, 2)
				},
				evaluatorRepositoryId: '5'
			});
		});

		it('treats the placeholder evaluator as none', async () => {
			const fetch = fakeFetch(() =>
				ok({
					dataset: { dataset_id: 'd-test', file_listing: {} },
					evaluator: {
						git_runner_image: 'ubuntu:18.04',
						git_runner_command: "echo 'this is no real evaluator'"
					}
				})
			);

			expect(await service(fetch).getDatasetSettings('d-test')).toMatchObject({
				evaluator: { kind: 'none' },
				hasData: false
			});
		});

		it('encodes the dataset request of E63 with the existing repository', async () => {
			const fetch = backend({ [`/tira-admin/edit-dataset/${DATASET.id}`]: {} });

			await service(fetch).updateDataset(DATASET);

			const body = bodyOf(apiRequests(fetch)[0]);
			expect(body).toMatchObject({
				dataset_id: DATASET.id,
				name: 'PAN test',
				task: 'pan-2025',
				type: 'test',
				upload_name: 'run.jsonl',
				is_confidential: true,
				publish: false,
				is_visible_to_participants: true,
				leaderboard_is_public: false,
				auto_unblind_runs: false,
				auto_unblind_evaluation: true,
				ir_datasets_id: 'msmarco',
				truth_format: ['qrels'],
				is_git_runner: true,
				git_runner_image: 'eval:1',
				git_runner_command: 'evaluate',
				use_existing_repository: true,
				git_repository_id: '42',
				command: 'obsolete',
				evaluator_image: 'obsolete'
			});
			// Empty formats and configurations are left out.
			expect(body).not.toHaveProperty('format');
			expect(body).not.toHaveProperty('format_configuration');
			expect(body).not.toHaveProperty('truth_format_configuration');
			expect(body).not.toHaveProperty('trusted_measures');
		});

		it('publishes a dataset that is not confidential', async () => {
			const fetch = backend({ [`/tira-admin/edit-dataset/${DATASET.id}`]: {} });

			await service(fetch).updateDataset({ ...DATASET, confidential: false });

			expect(bodyOf(apiRequests(fetch)[0])).toMatchObject({
				is_confidential: false,
				publish: true
			});
		});

		it('asks for a new repository if the dataset has none', async () => {
			const fetch = backend({ [`/tira-admin/edit-dataset/${DATASET.id}`]: {} });

			await service(fetch).updateDataset({ ...DATASET, evaluatorRepositoryId: undefined });

			expect(bodyOf(apiRequests(fetch)[0])).toMatchObject({
				use_existing_repository: false,
				git_repository_id: ''
			});
		});

		it('chooses a trusted evaluator by sending its measures', async () => {
			const fetch = backend({ [`/tira-admin/edit-dataset/${DATASET.id}`]: {} });
			const tira = service(fetch);

			await tira.updateDataset({
				...DATASET,
				evaluator: {
					kind: 'trusted',
					evaluator: 'classification',
					measures: ['f1'],
					additionalArgs: '{"labels":2}'
				}
			});
			await tira.updateDataset({ ...DATASET, evaluator: { kind: 'none' } });

			const [trusted, none] = apiRequests(fetch).map(bodyOf);
			expect(trusted).toMatchObject({
				trusted_measures: ['f1'],
				additional_args: '{"labels":2}',
				git_runner_image: 'ubuntu:18.04'
			});
			expect(none).not.toHaveProperty('trusted_measures');
			expect(none).toMatchObject({
				git_runner_image: 'ubuntu:18.04',
				git_runner_command: "echo 'this is no real evaluator'"
			});
		});

		it('lists the datasets of E7 and skips invalid ones', async () => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			const fetch = fakeFetch(() =>
				ok({
					task: { task_id: 't' },
					datasets: [
						{ dataset_id: 'a-training', display_name: 'A', leaderboard_is_public: true },
						{ dataset_id: 'b-test', display_name: '', is_confidential: false },
						{ display_name: 'no ID' }
					]
				})
			);

			expect(await service(fetch).listDatasets('t')).toEqual([
				{
					id: 'a-training',
					name: 'A',
					split: 'training',
					confidential: false,
					leaderboardPublic: true
				},
				{
					id: 'b-test',
					name: 'b-test',
					split: 'test',
					confidential: false,
					leaderboardPublic: undefined
				}
			]);
			expect(console.warn).toHaveBeenCalledOnce();
		});

		it('lists no datasets if E7 has none', async () => {
			expect(
				await service(fakeFetch(() => ok({ task: { task_id: 't' } }))).listDatasets('t')
			).toEqual([]);
		});
	});

	describe('createDataset', () => {
		const ADD = '/tira-admin/add-dataset/pan-2025';
		const NEW_ID = 'pan-2025-20250101-test';

		it('posts the settings and the Zenodo source and resolves to the new ID', async () => {
			const fetch = backend({ [ADD]: { dataset_id: NEW_ID } });

			const id = await service(fetch).createDataset(
				'pan-2025',
				{ ...DATASET, id: 'pan-2025', taskId: '' },
				{
					kind: 'zenodo',
					inputs: {
						url: ' https://zenodo.org/records/1/files/inputs.zip?download=1 ',
						directory: ' data ',
						renameTo: 'unused'
					},
					truths: {
						url: 'https://zenodo.org/records/1/files/truths.jsonl',
						directory: 'unused',
						renameTo: ' truths.jsonl '
					}
				}
			);

			expect(id).toBe(NEW_ID);
			const requests = apiRequests(fetch);
			expect(requests).toHaveLength(1);
			expect(requests[0].method).toBe('POST');
			expect(requests[0].headers.get('x-csrftoken')).toBe('csrf-1');
			const body = bodyOf(requests[0]);
			expect(body).toMatchObject({
				dataset_id: 'pan-2025',
				task: 'pan-2025',
				type: 'test',
				systemUrlHandle: 'https://zenodo.org/records/1/files/inputs.zip?download=1',
				systemUrlDirectory: 'data',
				truthUrlHandle: 'https://zenodo.org/records/1/files/truths.jsonl',
				truthFileRename: 'truths.jsonl'
			});
			expect(body).not.toHaveProperty('systemFileRename');
			expect(body).not.toHaveProperty('truthUrlDirectory');
		});

		it('sends no source for data that is uploaded later', async () => {
			const fetch = backend({ [ADD]: { dataset_id: NEW_ID } });

			await service(fetch).createDataset('pan-2025', DATASET, { kind: 'later' });

			expect(Object.keys(bodyOf(apiRequests(fetch)[0]))).not.toContain('systemUrlHandle');
		});

		it.each([
			['a confidential test', { split: 'test', confidential: true }],
			['a public training', { split: 'training', confidential: false }]
		] as const)('needs no second request for %s dataset', async (_, settings) => {
			const fetch = backend({ [ADD]: { dataset_id: NEW_ID } });

			await service(fetch).createDataset(
				'pan-2025',
				{ ...DATASET, ...settings, leaderboardPublic: false },
				{ kind: 'later' }
			);

			expect(apiRequests(fetch).map((request) => request.url.pathname)).toEqual([ADD]);
		});

		it.each([
			['a public leaderboard', { leaderboardPublic: true }],
			['public test data', { confidential: false }],
			['confidential training data', { split: 'training', confidential: true }]
		] as const)('applies %s with an edit of the new dataset', async (_, settings) => {
			const fetch = backend({
				[ADD]: { dataset_id: NEW_ID },
				[`/api/dataset/${NEW_ID}`]: {
					dataset: { dataset_id: NEW_ID },
					evaluator: { git_repository_id: 99 }
				},
				[`/tira-admin/edit-dataset/${NEW_ID}`]: {}
			});
			const wanted = { ...DATASET, evaluatorRepositoryId: undefined, ...settings };

			expect(await service(fetch).createDataset('pan-2025', wanted, { kind: 'later' })).toBe(
				NEW_ID
			);

			const requests = apiRequests(fetch);
			expect(requests.map((request) => `${request.method} ${request.url.pathname}`)).toEqual([
				`POST ${ADD}`,
				`GET /api/dataset/${NEW_ID}`,
				`POST /tira-admin/edit-dataset/${NEW_ID}`
			]);
			expect(requests[2].headers.get('x-csrftoken')).toBe('csrf-1');
			expect(bodyOf(requests[2])).toMatchObject({
				dataset_id: NEW_ID,
				task: 'pan-2025',
				is_confidential: wanted.confidential,
				publish: !wanted.confidential,
				leaderboard_is_public: wanted.leaderboardPublic,
				use_existing_repository: true,
				git_repository_id: '99'
			});
		});

		it('says the dataset exists if applying its visibility fails', async () => {
			const fetch = backend({
				[ADD]: { dataset_id: NEW_ID },
				[`/api/dataset/${NEW_ID}`]: { dataset: { dataset_id: NEW_ID } },
				[`/tira-admin/edit-dataset/${NEW_ID}`]: json({ status: 1, message: 'boom' })
			});

			const error = await rejection(
				service(fetch).createDataset(
					'pan-2025',
					{ ...DATASET, leaderboardPublic: true },
					{ kind: 'later' }
				)
			);

			expect(error.kind).toBe('server');
			expect(error.message).toContain(`The dataset ${NEW_ID} was created, but saving who can see`);
			expect(error.message).toContain('boom');
		});

		it('rejects if the backend reports a failure or names no dataset', async () => {
			const failed = backend({ [ADD]: json({ status: 1, message: 'bad type' }) });
			const nameless = backend({ [ADD]: { display_name: 'x' } });

			const failure = await rejection(
				service(failed).createDataset('pan-2025', DATASET, { kind: 'later' })
			);
			expect(failure.kind).toBe('server');
			expect(failure.message).toContain('bad type');
			expect(
				(await rejection(service(nameless).createDataset('pan-2025', DATASET, { kind: 'later' })))
					.kind
			).toBe('invalid-response');
		});
	});

	describe('overviews', () => {
		it('reads counts that arrive as numeric strings and skips invalid rows', async () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const fetch = fakeFetch(() =>
				ok({
					count_of_missing_reviews: [
						{ dataset_id: 'a', to_review: '3', submissions: 7 },
						{ dataset_id: 'b', to_review: 'many', submissions: 1 },
						{ dataset_id: 'c', to_review: -1, submissions: 1 },
						{ to_review: 1, submissions: 1 }
					]
				})
			);

			expect(await service(fetch).listMissingReviews('t')).toEqual([
				{ datasetId: 'a', unreviewed: 3, submissions: 7 }
			]);
			expect(warn).toHaveBeenCalledTimes(3);
		});

		it('lists registered teams with safe links only', async () => {
			const fetch = fakeFetch(() =>
				ok({
					count_of_team_submissions: [
						{
							team: 'a',
							token: true,
							reviewed: '2',
							to_review: 1,
							total: 3,
							link: 'https://tira.test/a'
						},
						{ team: 'b', reviewed: 0, to_review: 0, total: 0, link: 'javascript:alert(1)' }
					]
				})
			);

			expect(await service(fetch).listRegisteredTeams('t')).toEqual([
				{
					team: 'a',
					hasToken: true,
					reviewed: 2,
					unreviewed: 1,
					total: 3,
					url: 'https://tira.test/a'
				},
				{ team: 'b', hasToken: false, reviewed: 0, unreviewed: 0, total: 0, url: undefined }
			]);
		});

		it('merges a team the backend lists twice into one row', async () => {
			const fetch = fakeFetch(() =>
				ok({
					count_of_team_submissions: [
						{ team: 'a', reviewed: 2, to_review: 1, total: 3, token: false },
						{ team: 'hanswurst', reviewed: 0, to_review: 0, total: 0, token: true },
						{ team: 'hanswurst', reviewed: 1, to_review: 0, total: 1, token: false }
					]
				})
			);

			const teams = await service(fetch).listRegisteredTeams('t');

			expect(teams.map((team) => team.team)).toEqual(['a', 'hanswurst']);
			expect(teams[1]).toMatchObject({ hasToken: true, reviewed: 1, total: 1 });
		});

		it('lists team software and software executions', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.includes('executions')
					? ok({
							count_of_team_software_executions: [
								{
									team: 'a',
									software: 'bm25',
									software_id: 12,
									executed_on_unique_datasets: '2',
									executed_on_datasets: '5'
								}
							]
						})
					: ok({
							count_of_team_software: [
								{ team: 'a', software_count: '4', deleted_software_count: 1 }
							]
						})
			);
			const tira = service(fetch);

			expect(await tira.listTeamSoftware('t')).toEqual([
				{ team: 'a', softwareCount: 4, deletedSoftwareCount: 1, url: undefined }
			]);
			expect(await tira.listSoftwareExecutions('t')).toEqual([
				{ team: 'a', software: 'bm25', softwareId: '12', datasets: 2, runs: 5, url: undefined }
			]);
		});

		it('lists workers with their queues and finished jobs', async () => {
			const fetch = fakeFetch(() =>
				ok({
					active_workers: [
						{
							name: 'celery@gpu',
							uptime: 60,
							queues: '[{"name":"gpu"},"default",3]',
							tasks: [{}, {}],
							total: '{"run":3,"eval":4}'
						},
						{ name: 'celery@cpu', uptime: -1 }
					]
				})
			);

			expect(await service(fetch).listWorkers()).toEqual([
				{
					name: 'celery@gpu',
					uptime: 60,
					queues: ['gpu', 'default'],
					runningJobs: 2,
					finishedJobs: 7
				},
				{
					name: 'celery@cpu',
					uptime: undefined,
					queues: [],
					runningJobs: 0,
					finishedJobs: undefined
				}
			]);
		});

		it('lists running jobs with the details parsed from JSON text', async () => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			const fetch = fakeFetch(() =>
				ok({
					jobs: [
						{
							uuid: 'j1',
							vm_id: 'team-a',
							dataset_id: 'd',
							details: JSON.stringify({
								execution: { running: 'step 2' },
								started_at: '2025-01-01T10:00:00Z',
								stdOutput: 'line 1\nline 2'
							})
						},
						{
							uuid: 'j2',
							vm_id: 'team-b',
							dataset_id: 'd',
							details: JSON.stringify({ execution: { running: null, scheduling: 'queued' } })
						},
						{ uuid: 'j3', vm_id: 'team-c', dataset_id: 'd', details: 'not json' },
						{ vm_id: 'team-d', dataset_id: 'd' }
					]
				})
			);

			expect(await service(fetch).listRunningJobs('t')).toEqual([
				{
					id: 'j1',
					team: 'team-a',
					datasetId: 'd',
					state: 'running',
					startedAt: '2025-01-01T10:00:00Z',
					output: 'line 1\nline 2'
				},
				{
					id: 'j2',
					team: 'team-b',
					datasetId: 'd',
					state: 'scheduled',
					startedAt: undefined,
					output: undefined
				},
				{
					id: 'j3',
					team: 'team-c',
					datasetId: 'd',
					state: undefined,
					startedAt: undefined,
					output: undefined
				}
			]);
		});

		it('lists nothing if context has no list', async () => {
			expect(await service(fakeFetch(() => ok({}))).listRunningJobs('t')).toEqual([]);
		});
	});

	describe('errors', () => {
		it('rejects with the backend message as a server error if the envelope reports a failure', async () => {
			const fetch = fakeFetch(() => json({ status: '1', message: 'not an organizer' }));

			const error = await rejection(service(fetch).listRegisteredTeams('t'));

			expect(error.kind).toBe('server');
			expect(error.message).toContain('not an organizer');
		});

		it('rejects as forbidden on HTTP 405, for reads and writes', async () => {
			const fetch = backend({
				'/api/count-of-team-software/t': new Response('', { status: 405 }),
				[`/tira-admin/edit-dataset/${DATASET.id}`]: new Response('', { status: 405 })
			});
			const tira = service(fetch);

			expect((await rejection(tira.listTeamSoftware('t'))).kind).toBe('forbidden');
			expect((await rejection(tira.updateDataset(DATASET))).kind).toBe('forbidden');
		});

		it('rejects as unauthorized if a guest is redirected to the login page', async () => {
			const page = () =>
				new Response('<!doctype html><html>Login</html>', {
					headers: { 'content-type': 'text/html' }
				});
			const fetch = backend({
				'/api/task/t': page,
				...stored(),
				'/tira-admin/edit-task/pan-2025': page
			});
			const tira = service(fetch);

			expect((await rejection(tira.getTaskSettings('t'))).kind).toBe('unauthorized');
			expect((await rejection(tira.updateTask(TASK))).kind).toBe('unauthorized');
		});

		it('rejects a response without context as invalid', async () => {
			const fetch = fakeFetch(() => json({ status: 0 }));

			expect((await rejection(service(fetch).getTaskSettings('t'))).kind).toBe('invalid-response');
		});

		it('rejects on HTTP errors with their kind', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'crashed' }, 500));

			const error = await rejection(service(fetch).getDatasetSettings('d'));

			expect(error.kind).toBe('server');
			expect(error.status).toBe(500);
		});
	});
});
