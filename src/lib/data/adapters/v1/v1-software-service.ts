/**
 * `SoftwareService` for the planned TIRA 1.0 REST API.
 *
 * **Most endpoints here are proposals.** The target specification has `GET` and `POST
 * /v1/tasks/{taskId}/submissions` (V25, V26) and `GET /v1/users/{userId}/submissions` (V32), all
 * not implemented, and V26 only knows `type=repository`. Everything else a team needs for its
 * software is proposed in `docs/v1-proposal/software.md` (S1–S16) and marked `PROPOSAL` below.
 * An upload group is a submission with `type: "upload"`, as in P3 of the submit wizard
 * (`docs/v1-submission-api-proposal.md`).
 *
 * The proposal fixes what the legacy endpoints get wrong: the backend checks that the submission,
 * job or registry belongs to the team (audit S2), registry credentials come from their own endpoint
 * instead of every Docker response (audit S1), state changes are `POST`/`PATCH`/`DELETE` (audit S3), long work
 * answers 202, and errors are problem+json with real status codes.
 *
 * Until the backend implements them, this service only works against a mock of the proposal.
 */
import { DataSourceError } from '../../errors.ts';
import {
	assertOk,
	createHttpClient,
	expandPath,
	type ApiOptions,
	type JsonResponse
} from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import type {
	ComputeResources,
	DockerImage,
	ImportableSubmission,
	ReRankingDataset,
	SoftwareKind,
	SoftwareRunRequest,
	TeamJob,
	TeamSoftwareEntry,
	UploadGroupDetails
} from '../../model.ts';
import type { SoftwareService } from '../../software-service.ts';
import { v1CsrfToken } from './csrf.ts';
import { problemMessage } from './problem.ts';

/** The endpoints this adapter uses, written as in the specification or the proposal. */
const V1_SOFTWARE_ENDPOINTS = {
	/**
	 * V25 with PROPOSAL S1 (`filter[teamId]`, the team's submissions); V26 with PROPOSAL S4 (create
	 * Docker software), S12 (create the code repository) and S16 (import).
	 */
	submissions: '/v1/tasks/{taskId}/submissions',
	/** PROPOSAL S3 (GET), S5 (PATCH), S6 (DELETE): one submission of a team. */
	submission: '/v1/tasks/{taskId}/submissions/{submissionId}',
	/** PROPOSAL S7: runs a software on a dataset (replaces E39). */
	executions: '/v1/tasks/{taskId}/submissions/{submissionId}/executions',
	/** PROPOSAL S2: the resources a run can request (replaces the `resources` of E13). */
	resources: '/v1/tasks/{taskId}/resources',
	/** PROPOSAL S8: the team's images, without credentials (replaces E10). */
	registry: '/v1/tasks/{taskId}/teams/{teamId}/registry',
	/** PROPOSAL S9: asks the registry again (replaces E11). */
	registryRefresh: '/v1/tasks/{taskId}/teams/{teamId}/registry/refresh',
	/** PROPOSAL S10: the registry credentials, and nothing else returns them (fixes audit S1). */
	registryCredentials: '/v1/teams/{teamId}/registry/credentials',
	/** PROPOSAL S11: public (replaces E14). */
	reRankingDatasets: '/v1/tasks/{taskId}/reranking-datasets',
	/** PROPOSAL S13: the team's running jobs (replaces E12). */
	jobs: '/v1/tasks/{taskId}/teams/{teamId}/jobs',
	/** PROPOSAL S14: stops a job (replaces E40). */
	job: '/v1/tasks/{taskId}/teams/{teamId}/jobs/{jobId}',
	/** V32 with PROPOSAL S15 (`filter[teamId]`, response schema). */
	userSubmissions: '/v1/users/{userId}/submissions'
} as const;

/** The proposed `type` of a team's submission, by `SoftwareKind`. */
const SUBMISSION_TYPES = { docker: 'docker', code: 'repository' } as const;

/** S9 and S12 wait for the registry or GitHub. */
const SLOW_TIMEOUT_MS = 60_000;

export function createV1SoftwareService({ baseUrl, fetch }: ApiOptions): SoftwareService {
	// Acts for the signed-in user: sends the session cookie, also to an API on another origin of the
	// same site, and the CSRF token that Django requires for session-authenticated writes.
	const csrfToken = v1CsrfToken(createHttpClient({ baseUrl, fetch, credentials: 'include' }));
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });
	const send = (
		method: 'PATCH' | 'DELETE',
		path: string,
		body?: Readonly<Record<string, unknown>>
	) => (method === 'PATCH' ? http.patch(path, { body }) : http.delete(path));

	const checked = (response: JsonResponse) => assertOk(response, problemMessage);

	/** S1: the team's submissions of one type; 204 means none. */
	async function listSubmissions<T>(
		teamId: string,
		taskId: string,
		type: 'docker' | 'repository' | 'upload',
		convert: (submission: JsonObject) => T
	): Promise<T[]> {
		const response = checked(
			await http.get(expandPath(V1_SOFTWARE_ENDPOINTS.submissions, { taskId }), {
				'filter[teamId]': teamId,
				'filter[type]': type
			})
		);
		return listBody(response, (item, path) => convert(JsonObject.from(item, path)));
	}

	/** S3; `undefined` for 404 and for submissions of another team. */
	async function getSubmission(
		teamId: string,
		taskId: string,
		submissionId: string
	): Promise<JsonObject | undefined> {
		const response = await http.get(
			expandPath(V1_SOFTWARE_ENDPOINTS.submission, { taskId, submissionId })
		);
		if (response.status === 404) return undefined;
		const submission = JsonObject.from(checked(response).body, response.label);
		return submission.optionalString('teamId') === teamId ? submission : undefined;
	}

	function submissionPath(taskId: string, submissionId: string): string {
		return expandPath(V1_SOFTWARE_ENDPOINTS.submission, { taskId, submissionId });
	}

	return {
		async listSoftware({ teamId }, taskId, kind) {
			const [software, resources] = await Promise.all([
				listSubmissions(teamId, taskId, SUBMISSION_TYPES[kind], toSoftwareEntry),
				http.get(expandPath(V1_SOFTWARE_ENDPOINTS.resources, { taskId }))
			]);
			const resourcesBody = JsonObject.from(checked(resources).body, resources.label);
			return {
				software,
				resources: resourcesBody.has('resources')
					? skipInvalid(
							resourcesBody.array('resources', (item) => item),
							toResources,
							`${resources.label}.resources`
						)
					: []
			};
		},

		async getSoftware({ teamId }, taskId, softwareId) {
			const submission = await getSubmission(teamId, taskId, softwareId);
			// The same path serves upload groups, which are no software.
			return submission && submission.optionalString('type') !== 'upload'
				? toSoftwareEntry(submission)
				: undefined;
		},

		async addDockerSoftware({ teamId }, taskId, software) {
			const models = (software.huggingFaceModels ?? [])
				.map((model) => model.trim())
				.filter(Boolean);
			const response = checked(
				await http.post(expandPath(V1_SOFTWARE_ENDPOINTS.submissions, { taskId }), {
					body: {
						action: 'create',
						submission: {
							type: 'docker',
							visibility: 'private',
							teamId,
							image: software.image.trim(),
							command: software.command,
							inputSubmissionIds: [...software.inputSoftwareIds],
							huggingFaceModels: models
						}
					},
					timeoutMs: SLOW_TIMEOUT_MS
				})
			);
			return toSoftwareEntry(JsonObject.from(response.body, response.label));
		},

		async updateSoftware(_submitter, taskId, softwareId, details) {
			checked(
				await send('PATCH', submissionPath(taskId, softwareId), {
					displayName: details.name.trim(),
					description: details.description,
					paperUrl: details.paperUrl.trim(),
					reRanker: details.reRanker,
					reRankingInput: details.reRankingInput
				})
			);
		},

		async deleteSoftware(_submitter, taskId, softwareId) {
			// 204; 409 problem+json if it has reviewed runs.
			checked(await send('DELETE', submissionPath(taskId, softwareId)));
		},

		async runSoftware(_submitter, taskId, request) {
			// 202: the job is enqueued; `listJobs` shows it. For a re-ranker the backend takes the
			// dataset of `reRankingDatasetId`; `datasetId` is then ignored.
			checked(
				await http.post(
					expandPath(V1_SOFTWARE_ENDPOINTS.executions, {
						taskId,
						submissionId: request.softwareId
					}),
					{ body: executionBody(request), timeoutMs: SLOW_TIMEOUT_MS }
				)
			);
		},

		async getDockerEnvironment({ teamId }, taskId, options = {}) {
			const params = { taskId, teamId };
			const response = checked(
				options.refresh
					? await http.post(expandPath(V1_SOFTWARE_ENDPOINTS.registryRefresh, params), {
							timeoutMs: SLOW_TIMEOUT_MS
						})
					: await http.get(expandPath(V1_SOFTWARE_ENDPOINTS.registry, params))
			);
			const json = JsonObject.from(response.body, response.label);
			return {
				images: json.has('images')
					? skipInvalid(
							json.array('images', (item) => item),
							toDockerImage,
							`${response.label}.images`
						)
					: [],
				lastRefresh: json.optionalNonEmptyString('lastRefresh'),
				nextRefresh: json.optionalNonEmptyString('nextRefresh'),
				help: json.optionalNonEmptyString('help'),
				irTask: json.optionalBoolean('irTask') === true
			};
		},

		async getRegistryCredentials({ teamId }) {
			const response = await http.get(
				expandPath(V1_SOFTWARE_ENDPOINTS.registryCredentials, { teamId })
			);
			// 404: the team has no registry (yet), e.g. on a task without Docker submissions.
			if (response.status === 404) return undefined;
			const json = JsonObject.from(checked(response).body, response.label);
			const user = json.optionalNonEmptyString('user');
			const password = json.optionalNonEmptyString('password');
			return user && password ? { user, password } : undefined;
		},

		async listReRankingDatasets(taskId) {
			const response = checked(
				await http.get(expandPath(V1_SOFTWARE_ENDPOINTS.reRankingDatasets, { taskId }))
			);
			if (response.status === 204) return [];
			const json = JsonObject.from(response.body, response.label);
			return json.has('datasets')
				? skipInvalid(
						json.array('datasets', (item) => item),
						toReRankingDataset,
						`${response.label}.datasets`
					)
				: [];
		},

		async createCodeRepository({ teamId }, taskId, options) {
			const response = checked(
				await http.post(expandPath(V1_SOFTWARE_ENDPOINTS.submissions, { taskId }), {
					body: {
						action: 'create',
						submission: {
							type: 'repository',
							visibility: options.allowPublicRepository ? 'public' : 'private',
							teamId,
							owner: options.owner.trim()
						}
					},
					timeoutMs: SLOW_TIMEOUT_MS
				})
			);
			const json = JsonObject.from(response.body, response.label);
			const url = httpUrlOrUndefined(json.optionalString('url'));
			if (!url) {
				throw new DataSourceError(
					'invalid-response',
					`${response.label}: the response has no http(s) repository URL`
				);
			}
			return { url, owner: json.optionalNonEmptyString('owner') };
		},

		async listUploadGroups({ teamId }, taskId) {
			return listSubmissions(teamId, taskId, 'upload', toUploadGroup);
		},

		async getUploadGroup({ teamId }, taskId, groupId) {
			const submission = await getSubmission(teamId, taskId, groupId);
			return submission?.optionalString('type') === 'upload'
				? toUploadGroup(submission)
				: undefined;
		},

		async updateUploadGroup(_submitter, taskId, groupId, details) {
			// PATCH keeps what is not sent, so leaving out `metadata` keeps the stored answers.
			checked(
				await send('PATCH', submissionPath(taskId, groupId), {
					displayName: details.name.trim(),
					description: details.description,
					paperUrl: details.paperUrl.trim(),
					...(details.metadata ? { metadata: details.metadata } : {})
				})
			);
		},

		async deleteUploadGroup(_submitter, taskId, groupId) {
			checked(await send('DELETE', submissionPath(taskId, groupId)));
		},

		async listJobs({ teamId }, taskId) {
			const response = checked(
				await http.get(expandPath(V1_SOFTWARE_ENDPOINTS.jobs, { taskId, teamId }))
			);
			if (response.status === 204) return [];
			const json = JsonObject.from(response.body, response.label);
			return json.has('jobs')
				? skipInvalid(
						json.array('jobs', (item) => item),
						toJob,
						`${response.label}.jobs`
					)
				: [];
		},

		async stopJob({ teamId }, taskId, jobId) {
			// 202: the worker stops it within minutes.
			checked(
				await send('DELETE', expandPath(V1_SOFTWARE_ENDPOINTS.job, { taskId, teamId, jobId }))
			);
		},

		async listImportableSubmissions({ userId, teamId }) {
			const response = checked(
				await http.get(expandPath(V1_SOFTWARE_ENDPOINTS.userSubmissions, { userId }), {
					'filter[teamId]': teamId
				})
			);
			return listBody(response, toImportableSubmission).filter(
				(submission) => submission !== undefined
			);
		},

		async importSubmission({ teamId }, taskId, submission) {
			// 201 with the copy; not idempotent, so never retried.
			checked(
				await http.post(expandPath(V1_SOFTWARE_ENDPOINTS.submissions, { taskId }), {
					body: {
						action: 'import',
						teamId,
						submission: { id: submission.id, type: submission.kind }
					}
				})
			);
		}
	};
}

/** A plain JSON array, or nothing for 204. Items that do not match the proposal are skipped. */
function listBody<T>(response: JsonResponse, item: (value: unknown, path: string) => T): T[] {
	if (response.status === 204 || response.body === undefined) return [];
	if (!Array.isArray(response.body)) {
		throw new DataSourceError('invalid-response', `${response.label}: expected an array`);
	}
	return skipInvalid(response.body, item, response.label);
}

/** `V1TeamSubmission` with `type` `docker` or `repository` (PROPOSAL S1/S3). */
function toSoftwareEntry(submission: JsonObject): TeamSoftwareEntry {
	const type = submission.string('type');
	const kind: SoftwareKind | undefined =
		type === 'docker' ? 'docker' : type === 'repository' ? 'code' : undefined;
	if (!kind) {
		throw new DataSourceError(
			'invalid-response',
			`${submission.path}.type: expected docker or repository, got "${type}"`
		);
	}
	return {
		id: submission.nonEmptyString('id'),
		kind,
		name: submission.optionalString('displayName') ?? '',
		description: submission.optionalNonEmptyString('description'),
		paperUrl: httpUrlOrUndefined(submission.optionalString('paperUrl')),
		image: submission.optionalNonEmptyString('image'),
		tiraImage: submission.optionalNonEmptyString('tiraImage'),
		publicImage: submission.optionalNonEmptyString('publicImage'),
		command: submission.optionalNonEmptyString('command'),
		reRanker: submission.optionalBoolean('reRanker') === true,
		reRankingInput: submission.optionalBoolean('reRankingInput') === true,
		inputSoftwareIds: submission.nonEmptyStrings('inputSubmissionIds'),
		huggingFaceModels: submission.nonEmptyStrings('huggingFaceModels'),
		environmentVariables: submission.nonEmptyStrings('environmentVariables'),
		mounts: submission.nonEmptyStrings('mounts'),
		workflowConfiguration: stringRecord(submission.raw('workflowConfiguration')),
		imported: submission.optionalBoolean('imported') === true
	};
}

/** A JSON object of strings; other values are left out. */
function stringRecord(value: unknown): Record<string, string> {
	if (!isRecord(value)) return {};
	return Object.fromEntries(
		Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
	);
}

/**
 * The body of S7: JSON, or multipart when a mount is a ZIP upload. Then the JSON is the field
 * `execution` and each ZIP the file `mounts[<URL-encoded name>]`. The backend checks the declared variables
 * and mounts (422); the frontend rejects what the old form refused, before anything is sent.
 */
function executionBody(request: SoftwareRunRequest): FormData | Record<string, unknown> {
	const mounts: Record<string, unknown> = {};
	const uploads: [string, Blob, string][] = [];
	for (const [name, mount] of Object.entries(request.mounts ?? {})) {
		if (mount.kind === 'empty') {
			mounts[name] = { kind: 'empty' };
		} else if (mount.kind === 'output-of') {
			const runId = mount.runId.trim();
			if (!runId) {
				throw new DataSourceError('invalid-data', `Please provide a run ID for the mount ${name}`);
			}
			mounts[name] = { kind: 'output-of', runId };
		} else {
			const fileName = mount.file instanceof File ? mount.file.name : '';
			if (!fileName.toLowerCase().endsWith('.zip')) {
				throw new DataSourceError(
					'invalid-data',
					`Please select a .zip file for the mount ${name}`
				);
			}
			mounts[name] = { kind: 'upload' };
			uploads.push([name, mount.file, fileName]);
		}
	}
	const body = {
		datasetId: request.datasetId,
		resources: request.resources,
		reRankingDatasetId: request.reRankingDatasetId?.trim() || undefined,
		environment: request.environment,
		mounts: request.mounts ? mounts : undefined
	};
	if (uploads.length === 0) return body;
	const form = new FormData();
	form.set('execution', JSON.stringify(body));
	for (const [name, file, fileName] of uploads)
		form.set(`mounts[${encodeURIComponent(name)}]`, file, fileName);
	return form;
}

/** `V1TeamSubmission` with `type: "upload"`. */
function toUploadGroup(submission: JsonObject): UploadGroupDetails {
	const metadata = submission.raw('metadata');
	return {
		id: submission.nonEmptyString('id'),
		name: submission.optionalString('displayName') ?? '',
		description: submission.optionalNonEmptyString('description'),
		paperUrl: httpUrlOrUndefined(submission.optionalString('paperUrl')),
		renameTo: submission.optionalNonEmptyString('renameTo'),
		metadata: isRecord(metadata) ? metadata : undefined,
		imported: submission.optionalBoolean('imported') === true
	};
}

function toResources(item: unknown, path: string): ComputeResources {
	const json = JsonObject.from(item, path);
	return {
		id: json.nonEmptyString('id'),
		label: json.nonEmptyString('label'),
		cores: json.optionalCount('cores'),
		ramGb: json.optionalCount('ramGb'),
		gpus: json.optionalCount('gpus')
	};
}

function toDockerImage(item: unknown, path: string): DockerImage {
	const json = JsonObject.from(item, path);
	return {
		name: json.nonEmptyString('name'),
		createdAt: json.optionalNonEmptyString('createdAt'),
		size: json.optionalCount('size')
	};
}

function toReRankingDataset(item: unknown, path: string): ReRankingDataset {
	const json = JsonObject.from(item, path);
	return {
		id: json.nonEmptyString('id'),
		name: json.nonEmptyString('name'),
		sourceDatasetId: json.optionalNonEmptyString('sourceDatasetId')
	};
}

function toJob(item: unknown, path: string): TeamJob {
	const json = JsonObject.from(item, path);
	const state = json.optionalString('state');
	return {
		id: json.nonEmptyString('id'),
		softwareName: json.optionalNonEmptyString('softwareName'),
		datasetId: json.optionalNonEmptyString('datasetId'),
		state: state === 'scheduled' || state === 'running' ? state : undefined,
		startedAt: json.optionalNonEmptyString('startedAt'),
		output: json.optionalNonEmptyString('output')
	};
}

/** S15 lists every submission; code software is imported like Docker software. */
function toImportableSubmission(item: unknown, path: string): ImportableSubmission | undefined {
	const json = JsonObject.from(item, path);
	const type = json.string('type');
	const kind =
		type === 'upload'
			? 'upload'
			: type === 'docker' || type === 'repository'
				? 'docker'
				: undefined;
	if (!kind) return undefined;
	return {
		id: json.nonEmptyString('id'),
		kind,
		name: json.optionalString('displayName') ?? '',
		taskId: json.nonEmptyString('taskId')
	};
}
