import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { Submitter } from '../../submission-service.ts';
import { createV1SoftwareService } from './v1-software-service.ts';

const SUBMITTER: Submitter = { userId: 'jonas', teamId: 'team-a' };

function service(fetch: Fetch) {
	return createV1SoftwareService({ baseUrl: TEST_BASE_URL, fetch });
}

const csrf = () => json({ csrfToken: 'csrf-1' });
const problem = (status: number, detail: string) =>
	new Response(JSON.stringify({ title: 'Error', status, detail }), {
		status,
		headers: { 'content-type': 'application/problem+json' }
	});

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

/** Answers the CSRF endpoint and passes everything else to `handler`. */
function withCsrf(handler: (url: URL, request: RecordedRequest) => Response) {
	return fakeFetch((url, request) =>
		url.pathname === '/v1/auth/csrf' ? csrf() : handler(url, request)
	);
}

const DOCKER = {
	id: '17',
	type: 'docker',
	taskId: 'ir-task',
	teamId: 'team-a',
	visibility: 'private',
	displayName: 'bm25-baseline',
	description: 'BM25',
	paperUrl: 'https://example.org/paper.pdf',
	image: 'registry/team-a/bm25:1',
	tiraImage: 'registry/team-a/bm25:1-tira',
	command: '/run.sh $inputDataset $outputDir',
	reRanker: false,
	reRankingInput: true,
	inputSubmissionIds: ['5'],
	huggingFaceModels: ['org/model'],
	environmentVariables: ['API_KEY'],
	workflowConfiguration: { commit: 'abc123', retries: 3 },
	imported: false
};

const UPLOAD = {
	id: '5',
	type: 'upload',
	taskId: 'ir-task',
	teamId: 'team-a',
	visibility: 'private',
	displayName: 'My approach',
	renameTo: 'run.txt',
	metadata: { model: 'gpt-4' },
	imported: true
};

describe('v1 software service', () => {
	describe('listSoftware', () => {
		it('filters the submissions of the team (V25 + S1) and loads the resources (S2)', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname === '/v1/tasks/ir-task/resources'
					? json({
							resources: [{ id: 'small-resources', label: 'Small', cores: 1, ramGb: 10, gpus: 0 }]
						})
					: json([DOCKER])
			);

			const list = await service(fetch).listSoftware(SUBMITTER, 'ir-task', 'docker');

			expect(fetch.paths().sort()).toEqual([
				'/v1/tasks/ir-task/resources',
				'/v1/tasks/ir-task/submissions?filter[teamId]=team-a&filter[type]=docker'
			]);
			expect(list).toEqual({
				software: [
					{
						id: '17',
						kind: 'docker',
						name: 'bm25-baseline',
						description: 'BM25',
						paperUrl: 'https://example.org/paper.pdf',
						image: 'registry/team-a/bm25:1',
						tiraImage: 'registry/team-a/bm25:1-tira',
						publicImage: undefined,
						command: '/run.sh $inputDataset $outputDir',
						reRanker: false,
						reRankingInput: true,
						inputSoftwareIds: ['5'],
						huggingFaceModels: ['org/model'],
						environmentVariables: ['API_KEY'],
						mounts: [],
						workflowConfiguration: { commit: 'abc123' },
						imported: false
					}
				],
				resources: [{ id: 'small-resources', label: 'Small', cores: 1, ramGb: 10, gpus: 0 }]
			});
		});

		it('asks for `repository` submissions for code and takes 204 as none', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.endsWith('/resources')
					? json({ resources: [] })
					: new Response(null, { status: 204 })
			);

			expect(await service(fetch).listSoftware(SUBMITTER, 't', 'code')).toEqual({
				software: [],
				resources: []
			});
			expect(
				fetch.urls
					.find((url) => url.pathname.endsWith('/submissions'))
					?.searchParams.get('filter[type]')
			).toBe('repository');
		});

		it('rejects as unauthorized for 401', async () => {
			const fetch = fakeFetch(() => problem(401, 'sign in'));

			expect((await rejection(service(fetch).listSoftware(SUBMITTER, 't', 'docker'))).kind).toBe(
				'unauthorized'
			);
		});
	});

	describe('getSoftware', () => {
		it('loads one submission (S3)', async () => {
			const fetch = fakeFetch(() => json({ ...DOCKER, type: 'repository', imported: true }));

			expect(await service(fetch).getSoftware(SUBMITTER, 'ir-task', '17')).toMatchObject({
				id: '17',
				kind: 'code',
				imported: true
			});
			expect(fetch.paths()).toEqual(['/v1/tasks/ir-task/submissions/17']);
		});

		it('resolves undefined for 404, upload groups and other teams', async () => {
			const notFound = fakeFetch(() => problem(404, 'no such submission'));
			const upload = fakeFetch(() => json(UPLOAD));
			const other = fakeFetch(() => json({ ...DOCKER, teamId: 'team-b' }));

			expect(await service(notFound).getSoftware(SUBMITTER, 't', '1')).toBeUndefined();
			expect(await service(upload).getSoftware(SUBMITTER, 't', '5')).toBeUndefined();
			expect(await service(other).getSoftware(SUBMITTER, 't', '17')).toBeUndefined();
		});

		it('encodes the ID', async () => {
			const fetch = fakeFetch(() => problem(404, 'x'));

			await service(fetch).getSoftware(SUBMITTER, 'task 1', 'a/b');

			expect(fetch.urls[0].pathname).toBe('/v1/tasks/task%201/submissions/a%2Fb');
		});
	});

	describe('addDockerSoftware', () => {
		it('creates the software with V26 (S4) and the CSRF token', async () => {
			const fetch = withCsrf(() => json(DOCKER, 201));

			const software = await service(fetch).addDockerSoftware(SUBMITTER, 'ir-task', {
				image: ' registry/team-a/bm25:1 ',
				command: '/run.sh',
				inputSoftwareIds: ['5'],
				huggingFaceModels: [' org/model ', '']
			});

			const request = fetch.requests[1];
			expect(fetch.paths()).toEqual(['/v1/auth/csrf', '/v1/tasks/ir-task/submissions']);
			expect(request.method).toBe('POST');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
			expect(request.credentials).toBe('include');
			expect(bodyOf(request)).toEqual({
				action: 'create',
				submission: {
					type: 'docker',
					visibility: 'private',
					teamId: 'team-a',
					image: 'registry/team-a/bm25:1',
					command: '/run.sh',
					inputSubmissionIds: ['5'],
					huggingFaceModels: ['org/model']
				}
			});
			expect(software.id).toBe('17');
		});

		it('rejects with the problem detail', async () => {
			const fetch = withCsrf(() => problem(422, 'The image does not exist in your registry'));

			const error = await rejection(
				service(fetch).addDockerSoftware(SUBMITTER, 't', {
					image: 'x:1',
					command: 'c',
					inputSoftwareIds: []
				})
			);
			expect(error.message).toContain('The image does not exist in your registry');
		});
	});

	describe('updateSoftware and deleteSoftware', () => {
		it('patches the details (S5) with the CSRF token', async () => {
			const fetch = withCsrf(() => new Response(null, { status: 204 }));

			await service(fetch).updateSoftware(SUBMITTER, 'ir-task', '17', {
				name: ' BM25 ',
				description: 'text',
				paperUrl: '',
				reRanker: true,
				reRankingInput: false
			});

			const request = fetch.requests[1];
			expect(request.method).toBe('PATCH');
			expect(request.url.pathname).toBe('/v1/tasks/ir-task/submissions/17');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
			expect(request.headers.get('Content-Type')).toBe('application/json');
			expect(request.credentials).toBe('include');
			expect(bodyOf(request)).toEqual({
				displayName: 'BM25',
				description: 'text',
				paperUrl: '',
				reRanker: true,
				reRankingInput: false
			});
		});

		it('deletes (S6) and reports a conflict', async () => {
			const fetch = withCsrf(() => problem(409, 'The software has reviewed runs'));

			const error = await rejection(service(fetch).deleteSoftware(SUBMITTER, 'ir-task', '17'));

			expect(fetch.requests[1].method).toBe('DELETE');
			expect(fetch.requests[1].body).toBeUndefined();
			expect(error.kind).toBe('unexpected-status');
			expect(error.message).toContain('reviewed runs');
		});

		it('loads a fresh CSRF token and repeats the request once if the token is refused', async () => {
			let tokens = 0;
			let patches = 0;
			const fetch = fakeFetch((url) => {
				if (url.pathname === '/v1/auth/csrf') return json({ csrfToken: `csrf-${++tokens}` });
				patches += 1;
				return patches === 1
					? json({ detail: 'CSRF Failed: CSRF token incorrect.' }, 403)
					: new Response(null, { status: 204 });
			});

			await service(fetch).deleteSoftware(SUBMITTER, 't', '17');

			expect(fetch.requests.map(({ method }) => method)).toEqual([
				'GET',
				'DELETE',
				'GET',
				'DELETE'
			]);
			expect(fetch.requests[3].headers.get('X-CSRFToken')).toBe('csrf-2');
		});

		it('rejects with a network error if the request fails', async () => {
			const fetch = fakeFetch((url) => {
				if (url.pathname === '/v1/auth/csrf') return csrf();
				throw new TypeError('Failed to fetch');
			});

			expect((await rejection(service(fetch).deleteSoftware(SUBMITTER, 't', '1'))).kind).toBe(
				'network'
			);
		});
	});

	describe('runSoftware', () => {
		it('posts the execution (S7) as JSON and accepts 202', async () => {
			const fetch = withCsrf(() => json({ jobId: 'job-1' }, 202));

			await service(fetch).runSoftware(SUBMITTER, 'ir-task', {
				softwareId: '17',
				datasetId: 'd',
				resources: 'small-resources',
				reRankingDatasetId: 'd-bm25',
				environment: { API_KEY: 'k' },
				mounts: {
					cache: { kind: 'empty' },
					previous: { kind: 'output-of', runId: ' run-1 ' }
				}
			});

			expect(fetch.paths()[1]).toBe('/v1/tasks/ir-task/submissions/17/executions');
			expect(bodyOf(fetch.requests[1])).toEqual({
				datasetId: 'd',
				resources: 'small-resources',
				reRankingDatasetId: 'd-bm25',
				environment: { API_KEY: 'k' },
				mounts: { cache: { kind: 'empty' }, previous: { kind: 'output-of', runId: 'run-1' } }
			});
		});

		it('posts multipart when a mount is a ZIP upload', async () => {
			const fetch = withCsrf(() => json({ jobId: 'job-1' }, 202));
			const zip = new File(['PK'], 'index.zip', { type: 'application/zip' });

			await service(fetch).runSoftware(SUBMITTER, 'ir-task', {
				softwareId: '17',
				datasetId: 'd',
				resources: 'small-resources',
				mounts: { 'index dir': { kind: 'upload', file: zip } }
			});

			const form = fetch.requests[1].body as FormData;
			expect([...form.keys()]).toEqual(['execution', 'mounts[index%20dir]']);
			expect(JSON.parse(String(form.get('execution')))).toEqual({
				datasetId: 'd',
				resources: 'small-resources',
				mounts: { 'index dir': { kind: 'upload' } }
			});
			expect((form.get('mounts[index%20dir]') as File).name).toBe('index.zip');
		});

		it.each([
			['an upload that is not a ZIP', { kind: 'upload' as const, file: new File(['x'], 'x.tar') }],
			['an empty run ID', { kind: 'output-of' as const, runId: '' }]
		])('rejects %s before sending', async (_, mount) => {
			const fetch = withCsrf(() => json({}, 202));

			const error = await rejection(
				service(fetch).runSoftware(SUBMITTER, 't', {
					softwareId: '17',
					datasetId: 'd',
					resources: 'r',
					mounts: { data: mount }
				})
			);
			expect(error.kind).toBe('invalid-data');
			expect(fetch.urls).toHaveLength(0);
		});
	});

	describe('getDockerEnvironment and getRegistryCredentials', () => {
		const ENVIRONMENT = {
			images: [{ name: 'registry/team-a/bm25:1', createdAt: '2024-05-01T10:11:12Z', size: 1024 }],
			lastRefresh: '2024-05-01T10:11:12Z',
			help: '<p>Push your image</p>',
			irTask: true
		};

		it('loads the images from S8 only, without credentials', async () => {
			const fetch = fakeFetch(() => json(ENVIRONMENT));

			expect(await service(fetch).getDockerEnvironment(SUBMITTER, 'ir-task')).toEqual({
				images: [{ name: 'registry/team-a/bm25:1', createdAt: '2024-05-01T10:11:12Z', size: 1024 }],
				lastRefresh: '2024-05-01T10:11:12Z',
				nextRefresh: undefined,
				help: '<p>Push your image</p>',
				irTask: true
			});
			expect(fetch.paths()).toEqual(['/v1/tasks/ir-task/teams/team-a/registry']);
		});

		it('refreshes with a POST (S9)', async () => {
			const fetch = withCsrf(() => json(ENVIRONMENT));

			await service(fetch).getDockerEnvironment(SUBMITTER, 'ir-task', { refresh: true });

			expect(fetch.requests[1].method).toBe('POST');
			expect(fetch.requests[1].url.pathname).toBe(
				'/v1/tasks/ir-task/teams/team-a/registry/refresh'
			);
		});

		it('loads the credentials from their own endpoint (S10)', async () => {
			const fetch = fakeFetch(() => json({ user: 'tira-user-team-a', password: 'secret' }));

			expect(await service(fetch).getRegistryCredentials(SUBMITTER, 'ir-task')).toEqual({
				user: 'tira-user-team-a',
				password: 'secret'
			});
			expect(fetch.paths()).toEqual(['/v1/teams/team-a/registry/credentials']);
		});

		it('resolves undefined credentials for 404 and rejects 403', async () => {
			expect(
				await service(fakeFetch(() => problem(404, 'no registry'))).getRegistryCredentials(
					SUBMITTER,
					't'
				)
			).toBeUndefined();
			expect(
				(
					await rejection(
						service(fakeFetch(() => problem(403, 'not a member'))).getRegistryCredentials(
							SUBMITTER,
							't'
						)
					)
				).kind
			).toBe('forbidden');
		});
	});

	describe('listReRankingDatasets', () => {
		it('reads the public list (S11)', async () => {
			const fetch = fakeFetch(() =>
				json({ datasets: [{ id: 'd-bm25', name: 'BM25 top-100', sourceDatasetId: 'd' }] })
			);

			expect(await service(fetch).listReRankingDatasets('ir-task')).toEqual([
				{ id: 'd-bm25', name: 'BM25 top-100', sourceDatasetId: 'd' }
			]);
			expect(fetch.paths()).toEqual(['/v1/tasks/ir-task/reranking-datasets']);
		});
	});

	describe('createCodeRepository', () => {
		it('creates a repository submission with V26 (S12)', async () => {
			const fetch = withCsrf(() =>
				json(
					{
						type: 'repository',
						visibility: 'public',
						url: 'https://github.com/tira-io/ir-task-team-a',
						owner: 'octocat'
					},
					201
				)
			);

			const repository = await service(fetch).createCodeRepository(SUBMITTER, 'ir-task', {
				owner: ' octocat ',
				allowPublicRepository: true
			});

			expect(bodyOf(fetch.requests[1])).toEqual({
				action: 'create',
				submission: { type: 'repository', visibility: 'public', teamId: 'team-a', owner: 'octocat' }
			});
			expect(repository).toEqual({
				url: 'https://github.com/tira-io/ir-task-team-a',
				owner: 'octocat'
			});
		});

		it('rejects a response without an http(s) URL', async () => {
			const fetch = withCsrf(() => json({ type: 'repository', url: 'ftp://x' }, 201));

			expect(
				(
					await rejection(
						service(fetch).createCodeRepository(SUBMITTER, 't', {
							owner: 'o',
							allowPublicRepository: false
						})
					)
				).kind
			).toBe('invalid-response');
		});
	});

	describe('upload groups', () => {
		it('lists the upload submissions of the team (S1)', async () => {
			const fetch = fakeFetch(() => json([UPLOAD]));

			expect(await service(fetch).listUploadGroups(SUBMITTER, 'ir-task')).toEqual([
				{
					id: '5',
					name: 'My approach',
					description: undefined,
					paperUrl: undefined,
					renameTo: 'run.txt',
					metadata: { model: 'gpt-4' },
					imported: true
				}
			]);
			expect(fetch.paths()).toEqual([
				'/v1/tasks/ir-task/submissions?filter[teamId]=team-a&filter[type]=upload'
			]);
		});

		it('loads one group and resolves undefined for software and 404', async () => {
			expect(
				await service(fakeFetch(() => json(UPLOAD))).getUploadGroup(SUBMITTER, 't', '5')
			).toMatchObject({ id: '5', renameTo: 'run.txt' });
			expect(
				await service(fakeFetch(() => json(DOCKER))).getUploadGroup(SUBMITTER, 't', '17')
			).toBeUndefined();
			expect(
				await service(fakeFetch(() => problem(404, 'x'))).getUploadGroup(SUBMITTER, 't', '9')
			).toBeUndefined();
		});

		it('patches without `metadata` to keep the stored answers', async () => {
			const fetch = withCsrf(() => new Response(null, { status: 204 }));

			await service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '5', {
				name: 'New',
				description: '',
				paperUrl: ''
			});
			await service(fetch).updateUploadGroup(SUBMITTER, 'ir-task', '5', {
				name: 'New',
				description: '',
				paperUrl: '',
				metadata: { model: 'llama' }
			});

			const patches = fetch.requests.filter(({ method }) => method === 'PATCH');
			expect(patches.map(({ url }) => url.pathname)).toEqual([
				'/v1/tasks/ir-task/submissions/5',
				'/v1/tasks/ir-task/submissions/5'
			]);
			expect(bodyOf(patches[0])).toEqual({ displayName: 'New', description: '', paperUrl: '' });
			expect(bodyOf(patches[1])).toMatchObject({ metadata: { model: 'llama' } });
		});

		it('deletes a group with DELETE (S6)', async () => {
			const fetch = withCsrf(() => new Response(null, { status: 204 }));

			await service(fetch).deleteUploadGroup(SUBMITTER, 'ir-task', '5');

			expect(fetch.requests[1].method).toBe('DELETE');
			expect(fetch.requests[1].url.pathname).toBe('/v1/tasks/ir-task/submissions/5');
		});
	});

	describe('jobs', () => {
		it('lists the jobs of the team (S13)', async () => {
			const fetch = fakeFetch(() =>
				json({
					jobs: [
						{
							id: 'job-1',
							softwareName: 'bm25',
							datasetId: 'd',
							state: 'running',
							startedAt: '2024-05-01T10:11:12Z',
							output: 'Indexing …'
						},
						{ id: 'job-2', state: 'unknown' }
					]
				})
			);

			expect(await service(fetch).listJobs(SUBMITTER, 'ir-task')).toEqual([
				{
					id: 'job-1',
					softwareName: 'bm25',
					datasetId: 'd',
					state: 'running',
					startedAt: '2024-05-01T10:11:12Z',
					output: 'Indexing …'
				},
				{
					id: 'job-2',
					softwareName: undefined,
					datasetId: undefined,
					state: undefined,
					startedAt: undefined,
					output: undefined
				}
			]);
			expect(fetch.paths()).toEqual(['/v1/tasks/ir-task/teams/team-a/jobs']);
		});

		it('stops a job with DELETE (S14) and reports 404', async () => {
			const fetch = withCsrf(() => problem(404, 'no such job'));

			const error = await rejection(service(fetch).stopJob(SUBMITTER, 'ir-task', 'job-1'));

			expect(fetch.requests[1].method).toBe('DELETE');
			expect(fetch.requests[1].url.pathname).toBe('/v1/tasks/ir-task/teams/team-a/jobs/job-1');
			expect(error.kind).toBe('not-found');
		});
	});

	describe('import', () => {
		it('lists the submissions of the user for the team (V32 + S15)', async () => {
			const fetch = fakeFetch(() =>
				json([
					{ id: '17', type: 'docker', displayName: 'bm25', taskId: 'task-1' },
					{ id: '21', type: 'repository', displayName: 'from-git', taskId: 'task-1' },
					{ id: '5', type: 'upload', displayName: 'runs', taskId: 'task-2' },
					{ id: '9', type: 'vm', displayName: 'old', taskId: 'task-3' }
				])
			);

			expect(await service(fetch).listImportableSubmissions(SUBMITTER)).toEqual([
				{ id: '17', kind: 'docker', name: 'bm25', taskId: 'task-1' },
				{ id: '21', kind: 'docker', name: 'from-git', taskId: 'task-1' },
				{ id: '5', kind: 'upload', name: 'runs', taskId: 'task-2' }
			]);
			expect(fetch.paths()).toEqual(['/v1/users/jonas/submissions?filter[teamId]=team-a']);
		});

		it('takes 204 as no submissions', async () => {
			const fetch = fakeFetch(() => new Response(null, { status: 204 }));

			expect(await service(fetch).listImportableSubmissions(SUBMITTER)).toEqual([]);
		});

		it('imports with V26 `action: import` (S16)', async () => {
			const fetch = withCsrf(() => json(DOCKER, 201));

			await service(fetch).importSubmission(SUBMITTER, 'ir-task', { id: '17', kind: 'docker' });

			expect(fetch.requests[1].method).toBe('POST');
			expect(bodyOf(fetch.requests[1])).toEqual({
				action: 'import',
				teamId: 'team-a',
				submission: { id: '17', type: 'docker' }
			});
		});
	});
});
