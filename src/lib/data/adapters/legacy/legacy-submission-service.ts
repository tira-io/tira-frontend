/**
 * `SubmissionService` for the current TIRA API.
 *
 * Quirks handled here, so nothing outside this folder has to know them:
 * - Errors are HTTP 200 with `status: 1` in the body; "forbidden" is HTTP 405.
 * - A guest on a protected endpoint is redirected to the login page, which arrives as HTML.
 * - The token, the upload group and the Hugging Face model are created or downloaded by `GET`.
 *   Nothing may prefetch or retry them silently, and the service only calls them on demand.
 * - The `rename_to` of an upload group is not URL-encoded by the current frontend; here it is.
 * - Most calls are a `GET` or a `@csrf_exempt` `POST`. Naming an upload group (E37) is not: it needs
 *   the Django CSRF token from `/api/role` as `X-CSRFToken`, and the `csrftoken` cookie, which the
 *   browser sends with `credentials: 'include'`. On another origin, Django must list the frontend
 *   in `CSRF_TRUSTED_ORIGINS`, because it compares the `Origin` header.
 */
import { DataSourceError } from '../../errors.ts';
import { isHuggingFaceModel } from '../../huggingface.ts';
import {
	assertOk,
	buildUrl,
	createHttpClient,
	expandPath,
	type Fetch,
	type JsonResponse
} from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { resettableOnce } from '../../internal/once.ts';
import type { SubmissionService, UploadGroup } from '../../submission-service.ts';
import { submitAccess } from '../shared/submit-access.ts';
import { decodeEnvelope, legacyErrorMessage, type LegacyEnvelope } from './envelope.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
export const LEGACY_SUBMISSION_ENDPOINTS = {
	/** E3 */ role: '/api/role',
	/** E37 */ saveUploadGroup: '/task/{task_id}/vm/{vm_id}/save_software/upload/{upload_id}',
	/** E7 */ task: '/api/task/{task_id}',
	/** E15 */ token: '/api/token/{vm_id}',
	/** E44 */ uploadGroup: '/task/{task_id}/vm/{vm_id}/add_software/upload',
	/** E46 */ uploadRun: '/task/{task_id}/vm/{vm_id}/upload/{dataset_id}/{upload_id}',
	/** E41 */ huggingFaceModel: '/api/huggingface_model_mounts/vm/{vm_id}/{hf_model}',
	/** E48 */ actionTemplate: '/data-download/git-repo-template/{vm_id}/{task_id}.zip'
} as const;

/** Uploading a large run file takes a while. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
/** E41 downloads the model before it answers. */
const MODEL_DOWNLOAD_TIMEOUT_MS = 10 * 60_000;

export interface LegacySubmissionOptions {
	readonly baseUrl: string;
	readonly fetch: Fetch;
}

export function createLegacySubmissionService({
	baseUrl,
	fetch
}: LegacySubmissionOptions): SubmissionService {
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include' });

	/** Turns everything that is not a successful response into a `DataSourceError`. */
	function checked(response: JsonResponse): JsonResponse {
		if (response.status === 405) {
			throw new DataSourceError('forbidden', `${response.label}: access denied (HTTP 405)`, {
				status: 405
			});
		}
		assertOk(response, legacyErrorMessage);
		// A guest is redirected to the login page; `fetch` follows it and receives HTML.
		if (typeof response.body === 'string' && /^\s*</.test(response.body)) {
			throw new DataSourceError(
				'unauthorized',
				`${response.label}: the backend answered with a page instead of data (not signed in?)`
			);
		}
		return response;
	}

	/** The envelope of a response; rejects if the backend reports a failure in it. */
	function succeeded(response: JsonResponse): { envelope: LegacyEnvelope; label: string } {
		const envelope = decodeEnvelope(checked(response).body, response.label);
		if (envelope.failed) {
			throw new DataSourceError(
				'server',
				`${response.label}: ${envelope.message ?? 'the backend reported a failure'}`,
				{ status: response.status }
			);
		}
		return { envelope, label: response.label };
	}

	/** The CSRF token of the session, fetched when the first write needs it. */
	const csrfToken = resettableOnce(async () => {
		const response = await http.get(LEGACY_SUBMISSION_ENDPOINTS.role);
		return JsonObject.from(checked(response).body, response.label).nonEmptyString('csrf');
	});
	/** For the endpoints that enforce CSRF; the others are exempt and get no extra request. */
	const protectedHttp = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });

	return {
		async getSubmitAccess(taskId) {
			const [role, task] = await Promise.all([
				http.get(LEGACY_SUBMISSION_ENDPOINTS.role),
				http.get(expandPath(LEGACY_SUBMISSION_ENDPOINTS.task, { task_id: taskId }))
			]);

			const roleBody = JsonObject.from(checked(role).body, role.label);
			const roleName = roleBody.optionalString('role');
			if (roleName === undefined || roleName === 'guest' || roleName === 'forbidden') {
				return { kind: 'signed-out' };
			}
			const userId = roleBody.object('context').nonEmptyString('user_id');

			const taskEnvelope = decodeEnvelope(checked(task).body, task.label);
			const taskData = taskEnvelope.context?.optionalObject('task');
			if (taskEnvelope.failed || !taskEnvelope.context || !taskData) {
				throw new DataSourceError('not-found', `${task.label}: the task does not exist`, {
					status: task.status
				});
			}
			return submitAccess(
				userId,
				taskEnvelope.context.nonEmptyStrings('user_vms_for_task'),
				taskData.optionalBoolean('require_groups') === true ||
					taskData.optionalBoolean('restrict_groups') === true
			);
		},

		async getCliToken({ teamId }) {
			const { envelope, label } = succeeded(
				await http.get(expandPath(LEGACY_SUBMISSION_ENDPOINTS.token, { vm_id: teamId }))
			);
			if (!envelope.context) {
				throw new DataSourceError('invalid-response', `${label}: the response has no context`);
			}
			return envelope.context.nonEmptyString('token');
		},

		async createUploadGroup({ teamId }, taskId, options = {}) {
			const params = { task_id: taskId, vm_id: teamId };
			const { envelope, label } = succeeded(
				await http.get(expandPath(LEGACY_SUBMISSION_ENDPOINTS.uploadGroup, params), {
					rename_to: options.renameTo?.trim() || undefined
				})
			);
			const upload = envelope.context?.optionalObject('upload');
			if (!upload) {
				throw new DataSourceError(
					'invalid-response',
					`${label}: the response has no context.upload`
				);
			}
			const group = toUploadGroup(upload);

			// The endpoint above cannot name the group; that is a second request. If it fails, the group
			// exists without a name, so the message says which one.
			const displayName = options.displayName?.trim();
			if (!displayName) return group;
			try {
				const path = expandPath(LEGACY_SUBMISSION_ENDPOINTS.saveUploadGroup, {
					...params,
					upload_id: group.id
				});
				// `upload_metadata` is left out on purpose: a group has none yet, and the backend would
				// replace existing metadata with NULL if it were sent without it.
				succeeded(await protectedHttp.post(path, { body: { display_name: displayName } }));
			} catch (cause) {
				throw new DataSourceError(
					cause instanceof DataSourceError ? cause.kind : 'server',
					`The upload group ${group.id} was created, but naming it failed: ${cause instanceof Error ? cause.message : String(cause)}`,
					{ cause }
				);
			}
			return { ...group, displayName };
		},

		async uploadRun({ teamId }, taskId, upload) {
			const form = new FormData();
			form.set('file', upload.file);
			if (upload.displayName) form.set('display_name', upload.displayName);
			if (upload.description) form.set('description', upload.description);
			if (upload.metadata) form.set('upload_metadata', JSON.stringify(upload.metadata));

			const path = expandPath(LEGACY_SUBMISSION_ENDPOINTS.uploadRun, {
				task_id: taskId,
				vm_id: teamId,
				dataset_id: upload.datasetId,
				upload_id: upload.groupId
			});
			// `started_evaluation` in the response is always false, although the evaluation starts, so
			// it is ignored; a successful status means the file was accepted.
			succeeded(await http.post(path, { body: form, timeoutMs: UPLOAD_TIMEOUT_MS }));
		},

		async mountHuggingFaceModel({ teamId }, _taskId, model) {
			if (!isHuggingFaceModel(model)) {
				throw new DataSourceError(
					'invalid-data',
					`"${model}" is not a Hugging Face model name (organization/model-name)`
				);
			}
			// The backend expects `--` for the `/`. A valid name has exactly one.
			const path = expandPath(LEGACY_SUBMISSION_ENDPOINTS.huggingFaceModel, {
				vm_id: teamId,
				hf_model: model.trim().replace('/', '--')
			});
			const { envelope, label } = succeeded(
				await http.get(path, undefined, { timeoutMs: MODEL_DOWNLOAD_TIMEOUT_MS })
			);
			if (envelope.context?.optionalBoolean('hf_model_available') !== true) {
				throw new DataSourceError('server', `${label}: the model "${model}" is not available`);
			}
		},

		getActionTemplateUrl({ teamId }, taskId) {
			return buildUrl(
				baseUrl,
				expandPath(LEGACY_SUBMISSION_ENDPOINTS.actionTemplate, { vm_id: teamId, task_id: taskId })
			);
		}
	};
}

function toUploadGroup(upload: JsonObject): UploadGroup {
	return {
		id: upload.nonEmptyString('id'),
		displayName: upload.optionalNonEmptyString('display_name'),
		renameTo: upload.optionalNonEmptyString('rename_to')
	};
}
