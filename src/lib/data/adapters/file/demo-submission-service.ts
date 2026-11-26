/**
 * `SubmissionService` for the file data source: nothing leaves the browser. It lets the submit
 * wizard be developed and tested without a backend. The user is the `viewer` of the data file,
 * signed in as long as the demo session is; every task is open to their teams.
 */
import { isHuggingFaceModel } from '../../huggingface.ts';
import { DataSourceError } from '../../errors.ts';
import type { SignedInUser } from '../../session-service.ts';
import type { SubmissionService, UploadGroup } from '../../submission-service.ts';
import { submitAccess } from '../shared/submit-access.ts';
import { readSignedOut } from './demo-session-service.ts';

const DEMO_TOKEN = 'tira-demo-0000000000000000';

export function createDemoSubmissionService(viewer: SignedInUser | undefined): SubmissionService {
	let groups = 0;

	return {
		async getSubmitAccess() {
			if (!viewer || readSignedOut()) return { kind: 'signed-out' };
			return submitAccess(viewer.username, viewer.teams, false);
		},

		getCliToken: async () => DEMO_TOKEN,

		async createUploadGroup(_submitter, _taskId, options = {}): Promise<UploadGroup> {
			groups += 1;
			return {
				id: `demo-group-${groups}`,
				displayName: options.displayName,
				renameTo: options.renameTo
			};
		},

		uploadRun: async () => {},

		async mountHuggingFaceModel(_submitter, _taskId, model) {
			if (!isHuggingFaceModel(model)) {
				throw new DataSourceError('invalid-data', `"${model}" is not a Hugging Face model name`);
			}
		},

		getActionTemplateUrl: () => '#demo-action-template'
	};
}
