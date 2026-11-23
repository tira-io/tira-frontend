/**
 * `SubmissionService` for the file data source: nothing leaves the browser. It lets the submit
 * wizard be developed and tested without a backend, and answers like a signed-in, registered user.
 */
import { isHuggingFaceModel } from '../../huggingface.ts';
import { DataSourceError } from '../../errors.ts';
import type { SubmissionService, UploadGroup } from '../../submission-service.ts';

const DEMO_TOKEN = 'tira-demo-0000000000000000';

export function createDemoSubmissionService(): SubmissionService {
	let groups = 0;

	return {
		getSubmitter: async () => ({ userId: 'demo-user', teamId: 'demo-team' }),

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
