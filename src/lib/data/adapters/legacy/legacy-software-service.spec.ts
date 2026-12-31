import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { Submitter } from '../../submission-service.ts';
import { createLegacySoftwareService } from './legacy-software-service.ts';

const SUBMITTER: Submitter = { userId: 'jonas', teamId: 'team-a' };
const TOKEN = 'glpat-registry-secret-123';

function service(fetch: Fetch) {
	return createLegacySoftwareService({ baseUrl: TEST_BASE_URL, fetch });
}

const ok = (context: unknown = {}, status = 200) => json({ status: 0, context }, status);
const role = () => json({ status: 0, role: 'participant', csrf: 'csrf-1', context: {} });

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

function bodyOf(request: RecordedRequest): unknown {
	return JSON.parse(String(request.body));
}

/** `_docker_software_to_dict` of the backend, as E34 and E38 return it. */
function dockerSoftware(overrides: Record<string, unknown> = {}) {
	return {
		docker_software_id: 17,
		display_name: 'bm25-baseline',
		user_image_name: 'registry.webis.de/code-research/tira/tira-user-team-a/bm25:0.0.1',
		command: '/run.sh $inputDataset $outputDir',
		tira_image_name:
			'registry.webis.de/code-research/tira/tira-user-team-a/bm25:0.0.1-tira-docker-software-id-happy-cat',
		task_id: 'ir-task',
		vm_id: 'team-a',
		description: 'BM25 with default parameters',
		paper_link: 'https://example.org/paper.pdf',
		input_docker_software: null,
		source_code_active_branch: null,
		source_code_commit: null,
		source_code_remotes: null,
		input_docker_software_id: null,
		input_upload_id: null,
		ir_re_ranker: false,
		public_image_name: null,
		ir_re_ranking_input: true,
		previous_stages: null,
		tira_image_workdir: null,
		link_code: null,
		mount_hf_model: null,
		workflow_configuration: null,
		forward_environment_variable: [],
		cache_behaviour: null,
		mount_config: {},
		try_run_metadata: null,
		...overrides
	};
}

const RESOURCES = {
	'small-resources': {
		cores: 1,
		ram: 10,
		gpu: 0,
		data: 'no',
		description: 'Small (1 CPU Cores, 10GB of RAM)',
		key: 'small-resources'
	},
	'small-resources-gpu': {
		cores: 1,
		ram: 10,
		gpu: '1-nvidia-1080',
		data: 'no',
		description: 'Small (1 CPU Cores, 10GB of RAM, 1 Nvidia GTX 1080 with 8GB)',
		key: 'small-resources-gpu'
	}
};

/** `load_docker_data` of the backend. */
function dockerData(overrides: Record<string, unknown> = {}) {
	return {
		docker_images: [
			{
				image: 'registry.webis.de/code-research/tira/tira-user-team-a/bm25:0.0.1',
				architecture: 'amd64',
				created: '2024-05-01T10:11:12',
				size: '1.2 GB',
				raw_size: 1288490188,
				digest: 'sha256:abc'
			}
		],
		resources: Object.values(RESOURCES),
		docker_software_help: `<p>docker login -u tira-user-team-a -p ${TOKEN} registry.webis.de</p>`,
		docker_images_last_refresh: '2024-05-01 10:11:12.123456+00:00',
		docker_registry_user: 'tira-user-team-a',
		docker_registry_token: TOKEN,
		public_docker_softwares: [],
		task_is_an_information_retrieval_task: true,
		docker_images_next_refresh: '2024-05-01 10:12:12.123456+00:00',
		tira_initial_run_example: '# This example …',
		tira_final_run_example: '# Please append …',
		...overrides
	};
}

/** `upload_to_dict` of the backend, as E47 returns it. */
function uploadGroup(overrides: Record<string, unknown> = {}) {
	return {
		id: 5,
		task_id: 'ir-task',
		vm_id: 'team-a',
		dataset: null,
		last_edit: '2024-05-01T10:11:12Z',
		runs: [],
		display_name: 'My approach',
		description: 'Uploaded runs',
		paper_link: '',
		rename_to: null,
		upload_metadata: { model: 'gpt-4', open_weights: 'no' },
		...overrides
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('legacy software service', () => {
	describe('listSoftware', () => {
		it('reads where the code of a code submission comes from', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.endsWith('/docker')
					? ok({
							datasets: [],
							docker: { docker_softwares: [{ docker_software_id: 17, display_name: 'x' }] },
							resources: RESOURCES
						})
					: ok({
							docker_software_details: dockerSoftware({
								source_code_active_branch: 'main',
								source_code_commit: 'abc123',
								source_code_remotes: [
									{
										display_name: 'origin',
										name: 'git@github.com:team/code.git',
										href: 'https://github.com/team/code/tree/abc123'
									},
									{ display_name: 'bad', name: 'x', href: 'javascript:alert(1)' },
									{ display_name: 'ssh', name: 'git@github.com:team/other.git' },
									{ display_name: 'lab', name: 'https://git.example.org/team/code.git' }
								],
								link_code: 'https://github.com/team/code/tree/abc123/docker',
								tira_image_workdir: '/app',
								allow_network_access_on_request: true,
								try_run_metadata: { uuid: 'abc-123' }
							})
						})
			);

			const [software] = (await service(fetch).listSoftware(SUBMITTER, 'ir-task', 'docker'))
				.software;

			expect(software).toMatchObject({
				codeUrl: 'https://github.com/team/code/tree/abc123/docker',
				workdir: '/app',
				networkOnRequest: true,
				tryRunMetadataUrl: expect.stringMatching(/\/v1\/anonymous\/abc-123\.zip$/),
				sourceCode: {
					branch: 'main',
					commit: 'abc123',
					remotes: [
						{
							name: 'origin',
							url: 'git@github.com:team/code.git',
							commitUrl: 'https://github.com/team/code/tree/abc123'
						},
						{ name: 'bad', url: 'x', commitUrl: undefined },
						{
							name: 'ssh',
							url: 'git@github.com:team/other.git',
							commitUrl: 'https://github.com/team/other/tree/abc123'
						},
						{
							name: 'lab',
							url: 'https://git.example.org/team/code.git',
							commitUrl: 'https://git.example.org/team/code'
						}
					]
				}
			});
		});

		it('lists the Docker software with details and the resources', async () => {
			const fetch = fakeFetch((url) => {
				if (url.pathname === '/api/submissions-for-task/ir-task/team-a/docker') {
					return ok({
						datasets: [],
						docker: {
							docker_softwares: [
								{ docker_software_id: 17, display_name: 'bm25-baseline' },
								{ docker_software_id: 3, display_name: 'imported', type: 'docker' }
							]
						},
						resources: RESOURCES
					});
				}
				if (url.pathname === '/api/docker-softwares-details/team-a/17') {
					return ok({ docker_software_details: dockerSoftware() });
				}
				return ok({
					docker_software_details: dockerSoftware({
						docker_software_id: 3,
						display_name: 'imported',
						task_id: 'other-task',
						input_upload_id: 9,
						mount_hf_model: 'org/model-a  org/model-b',
						paper_link: 'javascript:alert(1)'
					})
				});
			});

			const list = await service(fetch).listSoftware(SUBMITTER, 'ir-task', 'docker');

			expect(fetch.paths().sort()).toEqual([
				'/api/docker-softwares-details/team-a/17',
				'/api/docker-softwares-details/team-a/3',
				'/api/submissions-for-task/ir-task/team-a/docker'
			]);
			expect(list.software).toEqual([
				{
					id: '17',
					kind: 'docker',
					name: 'bm25-baseline',
					description: 'BM25 with default parameters',
					paperUrl: 'https://example.org/paper.pdf',
					image: 'registry.webis.de/code-research/tira/tira-user-team-a/bm25:0.0.1',
					tiraImage:
						'registry.webis.de/code-research/tira/tira-user-team-a/bm25:0.0.1-tira-docker-software-id-happy-cat',
					publicImage: undefined,
					command: '/run.sh $inputDataset $outputDir',
					reRanker: false,
					reRankingInput: true,
					inputSoftwareIds: [],
					huggingFaceModels: [],
					environmentVariables: [],
					mounts: [],
					workflowConfiguration: {},
					imported: false,
					networkOnRequest: false,
					releasedForUsers: false,
					humanReview: { code: 'pending', execution: 'pending', comment: '' }
				},
				expect.objectContaining({
					id: '3',
					paperUrl: undefined,
					inputSoftwareIds: ['upload-9'],
					huggingFaceModels: ['org/model-a', 'org/model-b'],
					imported: true
				})
			]);
			expect(list.resources).toEqual([
				{
					id: 'small-resources',
					label: 'Small (1 CPU Cores, 10GB of RAM)',
					cores: 1,
					ramGb: 10,
					gpus: 0
				},
				{
					id: 'small-resources-gpu',
					label: 'Small (1 CPU Cores, 10GB of RAM, 1 Nvidia GTX 1080 with 8GB)',
					cores: 1,
					ramGb: 10,
					gpus: 1
				}
			]);
		});

		it('lists code submissions from `code.submissions`', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.startsWith('/api/submissions-for-task/')
					? ok({
							code: { submissions: [{ docker_software_id: 21, display_name: 'from-git' }] },
							resources: {}
						})
					: ok({
							docker_software_details: dockerSoftware({
								docker_software_id: 21,
								input_docker_software_id: 17,
								source_code_commit: 'abc123'
							})
						})
			);

			const list = await service(fetch).listSoftware(SUBMITTER, 'ir-task', 'code');

			expect(fetch.paths()[0]).toBe('/api/submissions-for-task/ir-task/team-a/code');
			expect(list.software).toEqual([
				expect.objectContaining({ id: '21', kind: 'code', inputSoftwareIds: ['17'] })
			]);
			expect(list.resources).toEqual([]);
		});

		it('skips a software whose details do not match the specification', async () => {
			vi.spyOn(console, 'warn').mockImplementation(() => {});
			const fetch = fakeFetch((url) =>
				url.pathname.startsWith('/api/submissions-for-task/')
					? ok({
							docker: {
								docker_softwares: [{ docker_software_id: 1 }, { docker_software_id: 2 }]
							}
						})
					: url.pathname.endsWith('/1')
						? ok({ docker_software_details: dockerSoftware({ docker_software_id: 1 }) })
						: ok({ docker_software_details: dockerSoftware({ docker_software_id: { x: 1 } }) })
			);

			const list = await service(fetch).listSoftware(SUBMITTER, 'ir-task', 'docker');

			expect(list.software.map(({ id }) => id)).toEqual(['1']);
		});

		it('rejects as forbidden on HTTP 405 and as unauthorized for the login page', async () => {
			const forbidden = fakeFetch(() => new Response('', { status: 405 }));
			const login = fakeFetch(
				() => new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } })
			);

			expect(
				(await rejection(service(forbidden).listSoftware(SUBMITTER, 't', 'docker'))).kind
			).toBe('forbidden');
			expect((await rejection(service(login).listSoftware(SUBMITTER, 't', 'docker'))).kind).toBe(
				'unauthorized'
			);
		});

		it('encodes task and team in the path', async () => {
			const fetch = fakeFetch(() => ok({ docker: { docker_softwares: [] } }));

			await service(fetch).listSoftware({ userId: 'u', teamId: 'team/x' }, 'task #1', 'docker');

			expect(fetch.urls[0].pathname).toBe('/api/submissions-for-task/task%20%231/team%2Fx/docker');
		});
	});

	describe('getSoftware', () => {
		it('loads the details without a task in the path', async () => {
			const fetch = fakeFetch(() => ok({ docker_software_details: dockerSoftware() }));

			const software = await service(fetch).getSoftware(SUBMITTER, 'ir-task', '17');

			expect(fetch.paths()).toEqual(['/api/docker-softwares-details/team-a/17']);
			expect(software).toMatchObject({ id: '17', kind: 'docker', imported: false });
		});

		it('reads declared variables, mounts and the fixed workflow settings (also as JSON text)', async () => {
			const fetch = fakeFetch(() =>
				ok({
					docker_software_details: dockerSoftware({
						forward_environment_variable: ['API_KEY', ''],
						mount_config: { index: 'ro' },
						workflow_configuration: JSON.stringify({
							workflow_configuration: 'internal',
							'GitHub workflow': 'tira-submission.yml',
							retries: 3
						})
					})
				})
			);

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', '17')).toMatchObject({
				environmentVariables: ['API_KEY'],
				mounts: ['index'],
				workflowConfiguration: { 'GitHub workflow': 'tira-submission.yml', retries: '3' }
			});
		});

		it('tells code submissions and imported software apart', async () => {
			const fetch = fakeFetch(() =>
				ok({
					docker_software_details: dockerSoftware({
						source_code_commit: 'abc',
						task_id: 'other-task'
					})
				})
			);

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', '17')).toMatchObject({
				kind: 'code',
				imported: true
			});
		});

		it('resolves undefined for the software of another team (no ownership check in E38)', async () => {
			const fetch = fakeFetch(() =>
				ok({ docker_software_details: dockerSoftware({ vm_id: 'team-b' }) })
			);

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', '17')).toBeUndefined();
		});

		it('resolves undefined without a request for IDs the backend cannot have', async () => {
			const fetch = fakeFetch(() => ok());

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', 'abc')).toBeUndefined();
			expect(fetch.urls).toHaveLength(0);
		});

		it('resolves undefined on HTTP 500 if the team lists confirm the ID is unknown', async () => {
			const fetch = fakeFetch((url) => {
				if (url.pathname.startsWith('/api/docker-softwares-details/')) {
					return new Response('<h1>Server Error (500)</h1>', {
						status: 500,
						headers: { 'content-type': 'text/html' }
					});
				}
				return url.pathname.endsWith('/docker')
					? ok({ docker: { docker_softwares: [{ docker_software_id: 1 }] } })
					: ok({ code: { submissions: [] } });
			});

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', '99')).toBeUndefined();
			expect(fetch.paths().sort()).toEqual([
				'/api/docker-softwares-details/team-a/99',
				'/api/submissions-for-task/ir-task/team-a/code',
				'/api/submissions-for-task/ir-task/team-a/docker'
			]);
		});

		it('rejects on HTTP 500 for a software the team has', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.startsWith('/api/docker-softwares-details/')
					? new Response('Server Error', { status: 500 })
					: url.pathname.endsWith('/docker')
						? ok({ docker: { docker_softwares: [{ docker_software_id: 17 }] } })
						: ok({ code: { submissions: [] } })
			);

			expect((await rejection(service(fetch).getSoftware(SUBMITTER, 'ir-task', '17'))).kind).toBe(
				'server'
			);
		});

		it('resolves undefined for an empty answer', async () => {
			const fetch = fakeFetch(() => ok({ docker_software_details: {} }));

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', '17')).toBeUndefined();
		});
	});

	describe('addDockerSoftware', () => {
		it('posts image, command and inputs like the old frontend and returns the new software', async () => {
			const fetch = fakeFetch(() =>
				json({ status: 0, message: 'ok', context: dockerSoftware({ docker_software_id: 30 }) })
			);

			const software = await service(fetch).addDockerSoftware(SUBMITTER, 'ir-task', {
				image: ' registry.webis.de/x/bm25:0.0.1 ',
				command: '/run.sh $inputDataset $outputDir',
				inputSoftwareIds: ['17', 'upload-5']
			});

			const [request] = fetch.requests;
			expect(request.method).toBe('POST');
			expect(fetch.paths()).toEqual(['/task/ir-task/vm/team-a/add_software/docker']);
			expect(bodyOf(request)).toEqual({
				image: 'registry.webis.de/x/bm25:0.0.1',
				command: '/run.sh $inputDataset $outputDir',
				inputJob: ['17', 'upload-5']
			});
			// `@csrf_exempt`: no token is fetched.
			expect(request.headers.get('X-CSRFToken')).toBeNull();
			expect(software).toMatchObject({ id: '30', kind: 'docker', imported: false });
		});

		it('sends the Hugging Face models and explains a partial failure', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'model not found' }));

			const error = await rejection(
				service(fetch).addDockerSoftware(SUBMITTER, 't', {
					image: 'a:b',
					command: 'c',
					inputSoftwareIds: [],
					huggingFaceModels: ['org/model']
				})
			);

			expect(bodyOf(fetch.requests[0])).toMatchObject({ mount_hf_model: ['org/model'] });
			expect(error.message).toContain('model not found');
			expect(error.message).toContain('without the Hugging Face models');
		});

		it('rejects with the validation message of the backend', async () => {
			const fetch = fakeFetch(() =>
				json({ status: 1, message: 'Please specify the associated docker command.' })
			);

			const error = await rejection(
				service(fetch).addDockerSoftware(SUBMITTER, 't', {
					image: 'a:b',
					command: '',
					inputSoftwareIds: []
				})
			);
			expect(error.message).toContain('Please specify the associated docker command.');
			expect(error.message).not.toContain('Hugging Face');
		});
	});

	describe('updateSoftware', () => {
		it('posts the details with the CSRF token (the old frontend sent none, M4)', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname === '/api/role'
					? role()
					: json({ status: 0, message: 'Software edited successfully' })
			);

			await service(fetch).updateSoftware(SUBMITTER, 'ir-task', '17', {
				name: ' BM25 ',
				description: 'New text',
				paperUrl: '',
				reRanker: true,
				reRankingInput: false
			});

			expect(fetch.paths()).toEqual([
				'/api/role',
				'/task/ir-task/vm/team-a/save_software/docker/17'
			]);
			const request = fetch.requests[1];
			expect(request.method).toBe('POST');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
			expect(request.credentials).toBe('omit');
			expect(bodyOf(request)).toEqual({
				display_name: 'BM25',
				description: 'New text',
				paper_link: '',
				ir_re_ranker: true,
				ir_re_ranking_input: false
			});
		});

		it('rejects with the message of a failure in a 200 response', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname === '/api/role'
					? role()
					: json({ status: 1, message: 'Error while editing software: boom' })
			);

			const error = await rejection(
				service(fetch).updateSoftware(SUBMITTER, 't', '17', {
					name: 'x',
					description: '',
					paperUrl: '',
					reRanker: false,
					reRankingInput: false
				})
			);
			expect(error.kind).toBe('server');
			expect(error.message).toContain('boom');
		});
	});

	describe('deleteSoftware', () => {
		it('deletes with a GET that answers 202', async () => {
			const fetch = fakeFetch(() => json({ status: 0 }, 202));

			await service(fetch).deleteSoftware(SUBMITTER, 'ir-task', '17');

			expect(fetch.requests.map(({ method }) => method)).toEqual(['GET']);
			expect(fetch.paths()).toEqual(['/task/ir-task/vm/team-a/delete_software/docker/17']);
		});

		it('rejects with the reason the backend gives with HTTP 500, without retrying', async () => {
			const fetch = fakeFetch(() =>
				json(
					{
						status: 1,
						message:
							'Cannot delete docker software, because it has a valid evaluation assigned (or it does not exist.)'
					},
					500
				)
			);

			const error = await rejection(service(fetch).deleteSoftware(SUBMITTER, 'ir-task', '17'));

			expect(error.kind).toBe('server');
			expect(error.message).toContain('valid evaluation assigned');
			expect(fetch.urls).toHaveLength(1);
		});
	});

	describe('runSoftware', () => {
		/** Answers role, E38 (with `software`), E14 and E39 (with `run`). */
		function respond(
			software: Record<string, unknown> = {},
			run: () => Response = () => ok({}, 202)
		) {
			return fakeFetch((url) => {
				if (url.pathname === '/api/role') return role();
				if (url.pathname.startsWith('/api/docker-softwares-details/')) {
					return ok({ docker_software_details: dockerSoftware(software) });
				}
				if (url.pathname.startsWith('/api/re-ranking-datasets/')) {
					return ok({
						re_ranking_datasets: [
							{
								dataset_id: 'd-bm25-top-100',
								display_name: 'BM25 top-100',
								original_dataset_id: 'msmarco-20240101-test'
							}
						]
					});
				}
				return run();
			});
		}

		const form = (request: RecordedRequest) => request.body as FormData;

		it('loads the software, then posts an empty multipart form with the CSRF token', async () => {
			const fetch = respond();

			await service(fetch).runSoftware(SUBMITTER, 'ir-task', {
				softwareId: '17',
				datasetId: 'msmarco-20240101-training',
				resources: 'small-resources-gpu'
			});

			expect(fetch.paths()).toEqual([
				'/api/docker-softwares-details/team-a/17',
				'/api/role',
				'/grpc/ir-task/team-a/run_execute/docker/msmarco-20240101-training/17/small-resources-gpu/none'
			]);
			const request = fetch.requests[2];
			expect(request.method).toBe('POST');
			expect(request.body).toBeInstanceOf(FormData);
			expect([...form(request).keys()]).toEqual([]);
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
		});

		it('sends the declared environment variables and mounts like ExistingDockerSubmission.vue', async () => {
			const fetch = respond({
				forward_environment_variable: ['API_KEY'],
				mount_config: JSON.stringify({ 'index dir': 'ro', cache: 'rw', previous: 'ro' })
			});
			const zip = new File(['PK'], 'index.zip', { type: 'application/zip' });

			await service(fetch).runSoftware(SUBMITTER, 'ir-task', {
				softwareId: '17',
				datasetId: 'd',
				resources: 'small-resources',
				environment: { API_KEY: 'secret-value', UNDECLARED: 'x' },
				mounts: {
					'index dir': { kind: 'upload', file: zip },
					previous: { kind: 'output-of', runId: ' 2024-05-01-10-11-12 ' }
				}
			});

			const body = form(fetch.requests[2]);
			expect([...body.keys()]).toEqual([
				'forward_environment_variable',
				'mount_config',
				'mount_config_upload_index%20dir'
			]);
			expect(JSON.parse(String(body.get('forward_environment_variable')))).toEqual({
				API_KEY: 'secret-value'
			});
			expect(JSON.parse(String(body.get('mount_config')))).toEqual({
				'index dir': 'UPLOAD_DIRECTORY',
				cache: 'EMPTY_DIR',
				previous: { source: 'OUTPUT_OF_OTHER_EXECUTION', run_id: '2024-05-01-10-11-12' }
			});
			expect((body.get('mount_config_upload_index%20dir') as File).name).toBe('index.zip');
		});

		it.each([
			['a missing environment variable', { forward_environment_variable: ['API_KEY'] }, {}],
			[
				'an upload that is not a ZIP',
				{ mount_config: { data: 'ro' } },
				{ mounts: { data: { kind: 'upload' as const, file: new File(['x'], 'data.tar') } } }
			],
			[
				'an empty run ID',
				{ mount_config: { data: 'ro' } },
				{ mounts: { data: { kind: 'output-of' as const, runId: ' ' } } }
			]
		])('rejects %s before posting', async (_, software, extra) => {
			const fetch = respond(software);

			const error = await rejection(
				service(fetch).runSoftware(SUBMITTER, 'ir-task', {
					softwareId: '17',
					datasetId: 'd',
					resources: 'small-resources',
					environment: { OTHER: 'secret-value' },
					...extra
				})
			);

			expect(error.kind).toBe('invalid-data');
			expect(error.message).not.toContain('secret-value');
			expect(fetch.paths()).toEqual(['/api/docker-softwares-details/team-a/17']);
		});

		it('runs a re-ranker on the source dataset of the re-ranking dataset (E14)', async () => {
			const fetch = respond({ ir_re_ranker: true });

			await service(fetch).runSoftware(SUBMITTER, 'ir-task', {
				softwareId: '17',
				datasetId: 'ignored',
				resources: 'small-resources',
				reRankingDatasetId: 'd-bm25-top-100'
			});

			expect(fetch.paths()).toContain('/api/re-ranking-datasets/ir-task');
			expect(fetch.paths().at(-1)).toBe(
				'/grpc/ir-task/team-a/run_execute/docker/msmarco-20240101-test/17/small-resources/d-bm25-top-100'
			);
		});

		it('rejects an unknown re-ranking dataset', async () => {
			const fetch = respond({ ir_re_ranker: true });

			const error = await rejection(
				service(fetch).runSoftware(SUBMITTER, 'ir-task', {
					softwareId: '17',
					datasetId: 'd',
					resources: 'small-resources',
					reRankingDatasetId: 'nope'
				})
			);
			expect(error.kind).toBe('not-found');
			expect(fetch.paths().some((path) => path.startsWith('/grpc/'))).toBe(false);
		});

		it('ignores the re-ranking dataset for software that is no re-ranker, like the old UI', async () => {
			const fetch = respond({ ir_re_ranker: false });

			await service(fetch).runSoftware(SUBMITTER, 'ir-task', {
				softwareId: '17',
				datasetId: 'd',
				resources: 'small-resources',
				reRankingDatasetId: 'd-bm25-top-100'
			});

			expect(fetch.paths().at(-1)).toBe(
				'/grpc/ir-task/team-a/run_execute/docker/d/17/small-resources/none'
			);
		});

		it('does not run the software of another team (no ownership check in E39)', async () => {
			const fetch = respond({ vm_id: 'team-b' });

			const error = await rejection(
				service(fetch).runSoftware(SUBMITTER, 'ir-task', {
					softwareId: '17',
					datasetId: 'd',
					resources: 'r'
				})
			);
			expect(error.kind).toBe('not-found');
			expect(fetch.urls).toHaveLength(1);
		});

		it('rejects with the refusal of the backend', async () => {
			const fetch = respond({}, () =>
				json({
					status: 1,
					message: 'No worker queue is registered for the requested resources.'
				})
			);

			const error = await rejection(
				service(fetch).runSoftware(SUBMITTER, 't', {
					softwareId: '17',
					datasetId: 'd',
					resources: 'r'
				})
			);
			expect(error.message).toContain('No worker queue is registered');
		});
	});

	describe('getRegistryCredentials', () => {
		it('reads the credentials from E10 without force-refresh', async () => {
			const fetch = fakeFetch(() => ok({ task: { task_id: 'ir-task' }, docker: dockerData() }));

			expect(await service(fetch).getRegistryCredentials(SUBMITTER, 'ir-task')).toEqual({
				user: 'tira-user-team-a',
				password: TOKEN
			});
			expect(fetch.paths()).toEqual(['/api/task/ir-task/user/team-a']);
		});

		it('resolves undefined for a task without the Docker pipeline', async () => {
			const fetch = fakeFetch(() => ok({ task: { task_id: 't' }, docker: false }));

			expect(await service(fetch).getRegistryCredentials(SUBMITTER, 't')).toBeUndefined();
		});
	});

	describe('getDockerEnvironment', () => {
		it('reads E10 without force-refresh, which would recreate the repository', async () => {
			const fetch = fakeFetch(() =>
				ok({ task: { task_id: 'ir-task', is_ir_task: true }, docker: dockerData(), vm: {} })
			);

			const environment = await service(fetch).getDockerEnvironment(SUBMITTER, 'ir-task');

			expect(fetch.paths()).toEqual(['/api/task/ir-task/user/team-a']);
			expect(fetch.urls[0].searchParams.has('force-refresh')).toBe(false);
			expect(environment).toEqual({
				images: [
					{
						name: 'registry.webis.de/code-research/tira/tira-user-team-a/bm25:0.0.1',
						createdAt: '2024-05-01T10:11:12',
						size: 1288490188
					}
				],
				lastRefresh: '2024-05-01T10:11:12.123456+00:00',
				nextRefresh: '2024-05-01T10:12:12.123456+00:00',
				help: '<p>docker login -u tira-user-team-a -p <password> registry.webis.de</p>',
				irTask: true
			});
		});

		it('refreshes with E11 and never with E10 force-refresh', async () => {
			const fetch = fakeFetch(() =>
				ok({ docker: dockerData({ docker_images_last_refresh: 'None' }) })
			);

			const environment = await service(fetch).getDockerEnvironment(SUBMITTER, 'ir-task', {
				refresh: true
			});

			expect(fetch.paths()).toEqual(['/api/task/ir-task/user/team-a/refresh-docker-images']);
			expect(fetch.urls.some((url) => url.searchParams.has('force-refresh'))).toBe(false);
			expect(environment.lastRefresh).toBeUndefined();
			expect(environment.images).toHaveLength(1);
		});

		it('has no registry and no images for a task without the Docker pipeline', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.endsWith('/refresh-docker-images')
					? ok({ docker: false })
					: ok({ task: { task_id: 't', is_ir_task: false }, docker: false })
			);

			expect(await service(fetch).getDockerEnvironment(SUBMITTER, 't', { refresh: true })).toEqual({
				images: [],
				irTask: false
			});
			expect(fetch.paths()).toEqual([
				'/api/task/t/user/team-a/refresh-docker-images',
				'/api/task/t/user/team-a'
			]);
		});

		it('keeps the registry password out of error messages', async () => {
			const fetch = fakeFetch(() => ok({ docker: dockerData({ docker_images: [{ image: 42 }] }) }));
			vi.spyOn(console, 'warn').mockImplementation(() => {});

			const environment = await service(fetch).getDockerEnvironment(SUBMITTER, 't');

			expect(environment.images).toEqual([]);
			expect(String(vi.mocked(console.warn).mock.calls)).not.toContain(TOKEN);
		});
	});

	describe('listReRankingDatasets', () => {
		it('reads the public list', async () => {
			const fetch = fakeFetch(() =>
				ok({
					re_ranking_datasets: [
						{
							dataset_id: 'msmarco-20240101-training-bm25',
							display_name: 'BM25 top-100 of MS MARCO',
							original_dataset_id: 'msmarco-20240101-training'
						}
					]
				})
			);

			expect(await service(fetch).listReRankingDatasets('ir-task')).toEqual([
				{
					id: 'msmarco-20240101-training-bm25',
					name: 'BM25 top-100 of MS MARCO',
					sourceDatasetId: 'msmarco-20240101-training'
				}
			]);
			expect(fetch.paths()).toEqual(['/api/re-ranking-datasets/ir-task']);
		});
	});

	describe('upload groups', () => {
		it('lists own and imported groups', async () => {
			const fetch = fakeFetch(() =>
				ok({
					datasets: [],
					all_uploadgroups: [
						{ id: 5, display_name: 'My approach' },
						{ id: 8, display_name: 'Imported', type: 'upload' }
					]
				})
			);

			expect(await service(fetch).listUploadGroups(SUBMITTER, 'ir-task')).toEqual([
				{ id: '5', name: 'My approach', imported: false },
				{ id: '8', name: 'Imported', imported: true }
			]);
			expect(fetch.paths()).toEqual(['/api/submissions-for-task/ir-task/team-a/upload']);
		});

		it('loads the details of a group', async () => {
			const fetch = fakeFetch(() =>
				ok({ upload_group_details: uploadGroup({ rename_to: 'run.txt' }) })
			);

			expect(await service(fetch).getUploadGroup(SUBMITTER, 'ir-task', '5')).toEqual({
				id: '5',
				name: 'My approach',
				description: 'Uploaded runs',
				paperUrl: undefined,
				renameTo: 'run.txt',
				metadata: { model: 'gpt-4', open_weights: 'no' },
				imported: false
			});
			expect(fetch.paths()).toEqual(['/api/upload-group-details/ir-task/team-a/5']);
		});

		it('resolves undefined for an unknown group (`status: "1"`)', async () => {
			const fetch = fakeFetch(() =>
				json({
					status: '1',
					message: 'An unexpected exception occurred: Upload matching query does not exist.'
				})
			);

			expect(await service(fetch).getUploadGroup(SUBMITTER, 'ir-task', '99')).toBeUndefined();
		});

		it('rejects for other failures of E47', async () => {
			const fetch = fakeFetch(() =>
				json({ status: '1', message: 'An unexpected exception occurred: database down' })
			);

			expect((await rejection(service(fetch).getUploadGroup(SUBMITTER, 't', '5'))).kind).toBe(
				'server'
			);
		});

		describe('updateUploadGroup', () => {
			const DETAILS = { name: ' New name ', description: 'New text', paperUrl: '' };

			function respond() {
				return fakeFetch((url) => {
					if (url.pathname === '/api/role') return role();
					if (url.pathname.startsWith('/api/upload-group-details/')) {
						return ok({ upload_group_details: uploadGroup() });
					}
					return json({ status: 0, message: 'Software edited successfully' });
				});
			}

			it('sends the stored metadata back when the caller leaves it out (E37 would erase it)', async () => {
				const fetch = respond();

				await service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '5', DETAILS);

				expect(fetch.paths()).toEqual([
					'/api/upload-group-details/ir-task/team-a/5',
					'/api/role',
					'/task/ir-task/vm/team-a/save_software/upload/5'
				]);
				const request = fetch.requests[2];
				expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
				expect(bodyOf(request)).toEqual({
					display_name: 'New name',
					description: 'New text',
					paper_link: '',
					upload_metadata: { model: 'gpt-4', open_weights: 'no' }
				});
			});

			it('replaces the metadata when the caller gives it', async () => {
				const fetch = respond();

				await service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '5', {
					...DETAILS,
					metadata: { model: 'llama' }
				});

				expect(bodyOf(fetch.requests[2])).toMatchObject({ upload_metadata: { model: 'llama' } });
			});

			it('leaves `upload_metadata` out if there is none', async () => {
				const fetch = fakeFetch((url) =>
					url.pathname === '/api/role'
						? role()
						: url.pathname.startsWith('/api/upload-group-details/')
							? ok({ upload_group_details: uploadGroup({ upload_metadata: null }) })
							: json({ status: 0 })
				);

				await service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '5', DETAILS);

				expect(bodyOf(fetch.requests[2])).not.toHaveProperty('upload_metadata');
			});

			it('rejects for an unknown group instead of succeeding silently', async () => {
				const fetch = fakeFetch(() =>
					json({ status: '1', message: 'Upload matching query does not exist.' })
				);

				const error = await rejection(
					service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '99', DETAILS)
				);
				expect(error.kind).toBe('not-found');
				expect(fetch.urls).toHaveLength(1);
			});

			it('rejects for an imported group, which E37 cannot change in this task', async () => {
				const fetch = fakeFetch(() =>
					ok({ upload_group_details: uploadGroup({ task_id: 'other-task' }) })
				);

				const error = await rejection(
					service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '5', DETAILS)
				);
				expect(error.kind).toBe('forbidden');
				expect(fetch.urls).toHaveLength(1);
			});
		});

		describe('deleteUploadGroup', () => {
			function respond(deleteAnswer: unknown) {
				return fakeFetch((url) =>
					url.pathname.startsWith('/api/upload-group-details/')
						? ok({ upload_group_details: uploadGroup() })
						: json(deleteAnswer)
				);
			}

			it('deletes the given group with a GET', async () => {
				const fetch = respond({ status: 0, message: 'ok' });

				await service(fetch).deleteUploadGroup(SUBMITTER, 'ir-task', '5');

				expect(fetch.paths()).toEqual([
					'/api/upload-group-details/ir-task/team-a/5',
					'/task/ir-task/vm/team-a/upload-delete/5'
				]);
			});

			it('rejects for a failure reported with `status: 0`', async () => {
				const fetch = respond({ status: 0, message: 'Failed database is locked' });

				const error = await rejection(service(fetch).deleteUploadGroup(SUBMITTER, 'ir-task', '5'));
				expect(error.kind).toBe('server');
				expect(error.message).toContain('database is locked');
			});

			it('rejects for an imported group without sending the delete', async () => {
				const fetch = fakeFetch(() =>
					ok({ upload_group_details: uploadGroup({ task_id: 'other-task' }) })
				);

				expect(
					(await rejection(service(fetch).deleteUploadGroup(SUBMITTER, 'ir-task', '5'))).kind
				).toBe('forbidden');
				expect(fetch.urls).toHaveLength(1);
			});
		});
	});

	describe('jobs', () => {
		const RUNNING = {
			run_id: 'b1f8-uuid',
			execution: { scheduling: 'done', execution: 'running', evaluation: 'pending' },
			stdOutput: 'Indexing 1000 documents …',
			started_at: '01.05. at 10:11:12',
			job_config: {
				software_name: 'bm25-baseline',
				image: 'registry/x:1',
				command: '/run.sh',
				cores: '1 CPU Cores',
				ram: '10 GB of RAM',
				gpu: '0 GPUs',
				data: 'd',
				dataset_type: 'train',
				dataset: 'msmarco-20240101-training',
				software_id: 'loading software id',
				task_id: 'ir-task'
			}
		};
		const SCHEDULED = {
			run_id: 'c2-uuid',
			execution: { scheduling: 'running', execution: 'pending', evaluation: 'pending' },
			stdOutput: '',
			started_at: 'pending',
			job_config: { software_name: 'software...', dataset: 'd-test' }
		};

		it('lists the jobs of the team', async () => {
			const fetch = fakeFetch(() => ok({ running_software: [RUNNING, JSON.stringify(SCHEDULED)] }));

			expect(await service(fetch).listJobs(SUBMITTER, 'ir-task')).toEqual([
				{
					id: 'b1f8-uuid',
					softwareName: 'bm25-baseline',
					datasetId: 'msmarco-20240101-training',
					state: 'running',
					startedAt: '01.05. at 10:11:12',
					output: 'Indexing 1000 documents …'
				},
				{
					id: 'c2-uuid',
					softwareName: undefined,
					datasetId: 'd-test',
					state: 'scheduled',
					startedAt: undefined,
					output: undefined
				}
			]);
			expect(fetch.paths()).toEqual(['/api/task/ir-task/user/team-a/software/running/false']);
		});

		it('stops a job of the team with a GET', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.includes('/software/running/')
					? ok({ running_software: [RUNNING] })
					: json({ status: 0, message: 'The run is getting stopped.' })
			);

			await service(fetch).stopJob(SUBMITTER, 'ir-task', 'b1f8-uuid');

			expect(fetch.paths()).toEqual([
				'/api/task/ir-task/user/team-a/software/running/false',
				'/grpc/ir-task/team-a/stop_docker_software/b1f8-uuid'
			]);
		});

		it('does not stop a job that is not one of the team (E40 stops any job)', async () => {
			const fetch = fakeFetch(() => ok({ running_software: [RUNNING] }));

			const error = await rejection(service(fetch).stopJob(SUBMITTER, 'ir-task', 'foreign'));

			expect(error.kind).toBe('not-found');
			expect(fetch.urls).toHaveLength(1);
		});

		it('rejects as not found when the job ended meanwhile', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.includes('/software/running/')
					? ok({ running_software: [RUNNING] })
					: json({
							status: 1,
							message:
								'I could not find the corresponding job. Maybe it is already about to be terminated'
						})
			);

			expect(
				(await rejection(service(fetch).stopJob(SUBMITTER, 'ir-task', 'b1f8-uuid'))).kind
			).toBe('not-found');
		});
	});

	describe('import', () => {
		it('lists the submissions of the team in all tasks', async () => {
			const fetch = fakeFetch(() =>
				ok({
					submissions_of_user: [
						{ title: 'task-1/bm25-baseline', task_id: 'task-1', type: 'docker', id: 17 },
						{ title: 'task-2/My approach', task_id: 'task-2', type: 'upload', id: 5 }
					]
				})
			);

			expect(await service(fetch).listImportableSubmissions(SUBMITTER)).toEqual([
				{ id: '17', kind: 'docker', name: 'bm25-baseline', taskId: 'task-1' },
				{ id: '5', kind: 'upload', name: 'My approach', taskId: 'task-2' }
			]);
			expect(fetch.paths()).toEqual(['/api/submissions-of-user/team-a']);
		});

		it('rejects for `{ status: 1 }` without a message', async () => {
			const fetch = fakeFetch(() => json({ status: 1 }));

			const error = await rejection(service(fetch).listImportableSubmissions(SUBMITTER));
			expect(error.kind).toBe('server');
			expect(error.message).toContain('could not be loaded');
		});

		it('imports with a GET and reports success', async () => {
			const fetch = fakeFetch(() => ok());

			await service(fetch).importSubmission(SUBMITTER, 'ir-task', { id: '17', kind: 'docker' });

			expect(fetch.paths()).toEqual(['/api/import-submission/ir-task/team-a/docker/17']);
			expect(fetch.requests[0].method).toBe('GET');
		});

		it('reports a failed import, which the old frontend ignored, and does not retry', async () => {
			const fetch = fakeFetch(() => json({ status: 1 }));

			const error = await rejection(
				service(fetch).importSubmission(SUBMITTER, 'ir-task', { id: '5', kind: 'upload' })
			);
			expect(error.message).toContain('could not be imported');
			expect(fetch.urls).toHaveLength(1);
		});
	});
});
