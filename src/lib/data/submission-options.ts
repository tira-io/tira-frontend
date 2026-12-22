/** The submission options of tasks whose organizers configured none. */
import {
	SUBMISSION_CHANNELS,
	type SubmissionOptions,
	type Task,
	type UploadField
} from './model.ts';

/** Everything is accepted, and runs are kept together in upload groups. */
export const DEFAULT_SUBMISSION_OPTIONS: SubmissionOptions = {
	channels: SUBMISSION_CHANNELS,
	runUpload: 'grouped',
	runFields: [],
	uploadOnWebsiteOnly: false
};

/** The form that describes a run if the organizers configured no fields of their own. */
export const DEFAULT_RUN_FIELDS: readonly UploadField[] = [
	{
		name: 'run_id',
		label: 'Name of your run',
		type: 'text',
		required: true,
		minLength: 3,
		maxLength: 19
	},
	{ name: 'description', label: 'Description', type: 'textarea', required: true, minLength: 3 }
];

export function submissionOptionsOf(task: Pick<Task, 'submissionOptions'>): SubmissionOptions {
	return task.submissionOptions ?? DEFAULT_SUBMISSION_OPTIONS;
}
