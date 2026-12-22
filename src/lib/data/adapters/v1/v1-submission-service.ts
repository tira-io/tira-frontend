/**
 * `SubmissionService` for the planned TIRA 1.0 REST API.
 *
 * **Most endpoints here are proposals.** The target specification only defines
 * `POST /v1/tasks/{taskId}/submissions` (not implemented in the backend, and only for
 * `type=repository`) and `GET /v1/user`. Everything the submit wizard needs beyond that is
 * proposed in `docs/v1-submission-api-proposal.md`, in the style of the existing operations, and
 * marked `PROPOSAL` below. They fix the flaws of the legacy endpoints they replace: state changes
 * are `POST`, errors are problem+json with real status codes, and long operations answer 202.
 *
 * Until the backend implements them, this service only works against a mock of the proposal.
 */
import { DataSourceError } from '../../errors.ts';
import { isHuggingFaceModel } from '../../huggingface.ts';
import {
	assertOk,
	buildUrl,
	createHttpClient,
	expandPath,
	type ApiOptions,
	type JsonResponse
} from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import type { TaskId } from '../../model.ts';
import type {
	SubmissionService,
	Submitter,
	UploadGroup,
	UploadGroupOptions
} from '../../submission-service.ts';
import { v1CsrfToken } from './csrf.ts';
import { problemMessage } from './problem.ts';

/** The endpoints this adapter uses, written as in the specification or the proposal. */
const V1_SUBMISSION_ENDPOINTS = {
	/** V31 */ user: '/v1/user',
	/** PROPOSAL P1: the teams the signed-in user can submit as, incl. their default team. */
	teams: '/v1/tasks/{taskId}/teams',
	/** PROPOSAL P2: creates a token for the signed-in user (replaces E15). */
	tokens: '/v1/user/tokens',
	/** V26 with a proposed `type=upload` (replaces E44, E37). */
	submissions: '/v1/tasks/{taskId}/submissions',
	/** PROPOSAL P4: uploads a run file into an upload group (replaces E46). */
	runs: '/v1/tasks/{taskId}/submissions/{submissionId}/runs',
	/** PROPOSAL P5: makes a model available, asynchronously (replaces E41). */
	models: '/v1/tasks/{taskId}/models',
	/** PROPOSAL P6: the GitHub Action template, for signed-in users only (replaces E48). */
	actionTemplate: '/v1/tasks/{taskId}/templates/github-action.zip'
} as const;

const UPLOAD_TIMEOUT_MS = 10 * 60_000;

export function createV1SubmissionService({ baseUrl, fetch }: ApiOptions): SubmissionService {
	// Acts for the signed-in user: sends the session cookie, also to an API on another origin of the
	// same site, and the CSRF token that Django requires for session-authenticated writes.
	const csrfToken = v1CsrfToken(createHttpClient({ baseUrl, fetch, credentials: 'include' }));
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });

	const checked = (response: JsonResponse) => assertOk(response, problemMessage);

	async function createUploadGroup(
		{ teamId }: Submitter,
		taskId: TaskId,
		options: UploadGroupOptions = {}
	): Promise<UploadGroup> {
		const response = checked(
			await http.post(expandPath(V1_SUBMISSION_ENDPOINTS.submissions, { taskId }), {
				body: {
					action: 'create',
					// The user may be in several teams; the backend checks the membership.
					teamId,
					submission: {
						type: 'upload',
						visibility: 'private',
						displayName: options.displayName?.trim() || undefined,
						renameTo: options.renameTo?.trim() || undefined
					}
				}
			})
		);
		return toUploadGroup(JsonObject.from(response.body, response.label));
	}

	return {
		async getSubmitAccess(taskId) {
			const [user, teams] = await Promise.all([
				http.get(V1_SUBMISSION_ENDPOINTS.user),
				http.get(expandPath(V1_SUBMISSION_ENDPOINTS.teams, { taskId }))
			]);
			if (user.status === 401 || teams.status === 401) return { kind: 'signed-out' };

			const userId = JsonObject.from(checked(user).body, user.label).nonEmptyString('username');
			const [first, ...rest] = JsonObject.from(checked(teams).body, teams.label).nonEmptyStrings(
				'teams'
			);
			// The backend decides which teams may submit, including the default team of open tasks.
			// None means the task requires registration.
			return first === undefined
				? { kind: 'register', userId }
				: { kind: 'teams', userId, teamIds: [first, ...rest] };
		},

		async getCliToken() {
			const response = checked(await http.post(V1_SUBMISSION_ENDPOINTS.tokens));
			return JsonObject.from(response.body, response.label).nonEmptyString('token');
		},

		createUploadGroup,

		async uploadRun(submitter, taskId, upload) {
			// Like the legacy backend, which names the group of a run without one after it.
			const groupId =
				upload.groupId ??
				(await createUploadGroup(submitter, taskId, { displayName: upload.displayName })).id;
			const form = new FormData();
			form.set('datasetId', upload.datasetId);
			form.set('file', upload.file);
			if (upload.displayName) form.set('displayName', upload.displayName);
			if (upload.description) form.set('description', upload.description);
			if (upload.metadata) form.set('metadata', JSON.stringify(upload.metadata));

			const path = expandPath(V1_SUBMISSION_ENDPOINTS.runs, {
				taskId,
				submissionId: groupId
			});
			checked(await http.post(path, { body: form, timeoutMs: UPLOAD_TIMEOUT_MS }));
		},

		async mountHuggingFaceModel(_submitter, taskId, model) {
			if (!isHuggingFaceModel(model)) {
				throw new DataSourceError(
					'invalid-data',
					`"${model}" is not a Hugging Face model name (organization/model-name)`
				);
			}
			// 202: the backend downloads the model in the background. Its availability is not awaited.
			checked(
				await http.post(expandPath(V1_SUBMISSION_ENDPOINTS.models, { taskId }), {
					body: { source: 'huggingface', name: model.trim() }
				})
			);
		},

		getActionTemplateUrl(_submitter, taskId) {
			return buildUrl(baseUrl, expandPath(V1_SUBMISSION_ENDPOINTS.actionTemplate, { taskId }));
		}
	};
}

function toUploadGroup(submission: JsonObject): UploadGroup {
	return {
		id: submission.nonEmptyString('id'),
		displayName: submission.optionalNonEmptyString('displayName'),
		renameTo: submission.optionalNonEmptyString('renameTo')
	};
}
