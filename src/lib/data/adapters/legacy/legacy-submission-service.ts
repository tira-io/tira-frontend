/**
 * `SubmissionService` for the current TIRA API.
 *
 * Quirks handled here, so nothing outside this folder has to know them:
 * - Errors are HTTP 200 with `status: 1` in the body; "forbidden" is HTTP 405.
 * - A guest on a protected endpoint is redirected to the login page, which arrives as HTML.
 * - The token, the upload group and the Hugging Face model are created or downloaded by `GET`.
 *   Nothing may prefetch or retry them silently, and the service only calls them on demand.
 * - The `rename_to` of an upload group is not URL-encoded by the current frontend; here it is.
 * - An uploaded run needs an upload group. `new-submission` in its place makes the backend create one
 *   and name it like the run.
 * - Most calls are a `GET` or a `@csrf_exempt` `POST`. Naming an upload group (E37) is not: it needs
 *   the CSRF token (see `write-client.ts`).
 */
import { DataSourceError } from '../../errors.ts';
import { isHuggingFaceModel } from '../../huggingface.ts';
import { buildUrl, expandPath, type ApiOptions } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import type { SubmissionService, UploadGroup } from '../../submission-service.ts';
import { submitAccess } from '../shared/submit-access.ts';
import { decodeEnvelope } from './envelope.ts';
import { idOf } from './ids.ts';
import { createLegacyWriteClient } from './write-client.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_SUBMISSION_ENDPOINTS = {
	/** E3 */ role: '/api/role',
	/** E37 */ saveUploadGroup: '/task/{task_id}/vm/{vm_id}/save_software/upload/{upload_id}',
	/** E7 */ task: '/api/task/{task_id}',
	/** E15 */ token: '/api/token/{vm_id}',
	/** E44 */ uploadGroup: '/task/{task_id}/vm/{vm_id}/add_software/upload',
	/** E46 */ uploadRun: '/task/{task_id}/vm/{vm_id}/upload/{dataset_id}/{upload_id}',
	/** E41 */ huggingFaceModel: '/api/huggingface_model_mounts/vm/{vm_id}/{hf_model}',
	/** E48 */ actionTemplate: '/data-download/git-repo-template/{vm_id}/{task_id}.zip'
} as const;

/** The upload ID that makes the backend create a group for the run. */
const NEW_GROUP = 'new-submission';

/** Uploading a large run file takes a while. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
/** E41 downloads the model before it answers. */
const MODEL_DOWNLOAD_TIMEOUT_MS = 10 * 60_000;

export function createLegacySubmissionService(options: ApiOptions): SubmissionService {
	const { http, protectedHttp, checked, successEnvelope } = createLegacyWriteClient(options);
	const { baseUrl } = options;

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
			const { envelope, label } = successEnvelope(
				await http.get(expandPath(LEGACY_SUBMISSION_ENDPOINTS.token, { vm_id: teamId }))
			);
			if (!envelope.context) {
				throw new DataSourceError('invalid-response', `${label}: the response has no context`);
			}
			return envelope.context.nonEmptyString('token');
		},

		async createUploadGroup({ teamId }, taskId, options = {}) {
			const params = { task_id: taskId, vm_id: teamId };
			const { envelope, label } = successEnvelope(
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
				// The backend stores every field it knows: without a description it fails, and without a
				// link the group would lose its own. The placeholder description of a new group goes.
				successEnvelope(
					await protectedHttp.post(path, {
						body: { display_name: displayName, description: '', paper_link: '' }
					})
				);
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
				upload_id: upload.groupId ?? NEW_GROUP
			});
			// `started_evaluation` in the response is always false, although the evaluation starts, so
			// it is ignored; a successful status means the file was accepted.
			successEnvelope(await http.post(path, { body: form, timeoutMs: UPLOAD_TIMEOUT_MS }));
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
			const { envelope, label } = successEnvelope(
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
		id: idOf(upload, 'id'),
		displayName: upload.optionalNonEmptyString('display_name'),
		renameTo: upload.optionalNonEmptyString('rename_to')
	};
}
