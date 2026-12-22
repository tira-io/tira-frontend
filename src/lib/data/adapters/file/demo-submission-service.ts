/**
 * `SubmissionService` for the file data source: nothing leaves the browser. It lets the submit
 * wizard be developed and tested without a backend: an uploaded run is listed under Submissions
 * (`demo-uploads.ts`), but its file is not read, except that an empty one is refused like by the
 * format check of the backend. The user is the `viewer` of the data file,
 * signed in as long as the demo session is. Every task is open to their teams, except the tasks
 * that require a registration: there, only the teams they registered in the demo count.
 */
import { isHuggingFaceModel } from '../../huggingface.ts';
import { DataSourceError } from '../../errors.ts';
import type { SignedInUser } from '../../session-service.ts';
import type { SubmissionService } from '../../submission-service.ts';
import { submitAccess } from '../shared/submit-access.ts';
import { registeredTeams } from './demo-registrations.ts';
import { readSignedOut } from './demo-session-service.ts';
import { addUploadedRun, addUploadGroup } from './demo-uploads.ts';

const DEMO_TOKEN = 'tira-demo-0000000000000000';

export function createDemoSubmissionService(
	viewer: SignedInUser | undefined,
	registrationRequired: ReadonlySet<string> = new Set()
): SubmissionService {
	return {
		async getSubmitAccess(taskId) {
			if (!viewer || readSignedOut()) return { kind: 'signed-out' };
			if (registrationRequired.has(taskId)) {
				return submitAccess(viewer.username, registeredTeams(taskId), true);
			}
			return submitAccess(viewer.username, viewer.teams, false);
		},

		getCliToken: async () => DEMO_TOKEN,

		async createUploadGroup({ teamId }, taskId, options = {}) {
			const name = options.displayName?.trim() || 'New upload group';
			const renameTo = options.renameTo?.trim() || undefined;
			const { id } = addUploadGroup(taskId, teamId, { name, renameTo });
			return { id, displayName: name, renameTo };
		},

		async uploadRun({ teamId }, taskId, upload) {
			if (upload.file.size === 0) {
				throw new DataSourceError('server', 'Demo: the uploaded file is empty');
			}
			const { groupId, datasetId, displayName, description, metadata } = upload;
			const group =
				groupId ??
				addUploadGroup(taskId, teamId, {
					name: displayName ?? 'Uploaded run',
					description,
					metadata
				}).id;
			addUploadedRun(taskId, teamId, { groupId: group, datasetId });
		},

		async mountHuggingFaceModel(_submitter, _taskId, model) {
			if (!isHuggingFaceModel(model)) {
				throw new DataSourceError('invalid-data', `"${model}" is not a Hugging Face model name`);
			}
		},

		getActionTemplateUrl: () => '#demo-action-template'
	};
}
