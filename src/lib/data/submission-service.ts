import type { TaskId } from './model.ts';

/** The signed-in user, acting for the team they are registered with for a task. */
export interface Submitter {
	readonly userId: string;
	/** The team (legacy: "VM") the user submits for. Whatever the user does, it is done for this team. */
	readonly teamId: string;
}

/** The runs of one approach, kept together across datasets. */
export interface UploadGroup {
	readonly id: string;
	readonly displayName?: string;
	/** Every uploaded file is renamed to this; absent if the organizers' naming applies. */
	readonly renameTo?: string;
}

export interface UploadGroupOptions {
	/** Name of the approach. */
	readonly displayName?: string;
	/** Name every file of the group is renamed to. Expert option. */
	readonly renameTo?: string;
}

export interface RunUpload {
	readonly groupId: string;
	readonly datasetId: string;
	readonly file: Blob;
	readonly displayName?: string;
	readonly description?: string;
	/** Answers to the task-specific upload form fields. */
	readonly metadata?: Readonly<Record<string, unknown>>;
}

/**
 * The actions of the submit wizard. They change state in the backend, so unlike `DataSource` they
 * need the signed-in user, and each rejects with a `DataSourceError` on failure. Call them from
 * event handlers and show the error next to the action, not through SvelteKit's error page.
 *
 * Implemented once per backend (legacy API, v1 API, demo), selected like the data source with
 * `getSubmissionService()`.
 */
export interface SubmissionService {
	/**
	 * The signed-in user and their team for the task. `undefined` if nobody is signed in or the
	 * user has no team registered for the task; the wizard then asks them to sign in or register.
	 */
	getSubmitter(taskId: TaskId): Promise<Submitter | undefined>;

	/**
	 * The token of the TIRA client. The backend creates it on first use, so ask for it when the user
	 * reveals or copies it, not when the wizard opens.
	 */
	getCliToken(submitter: Submitter): Promise<string>;

	createUploadGroup(
		submitter: Submitter,
		taskId: TaskId,
		options?: UploadGroupOptions
	): Promise<UploadGroup>;

	/** Resolves once the backend accepted the file. Its evaluation then runs in the backend. */
	uploadRun(submitter: Submitter, taskId: TaskId, upload: RunUpload): Promise<void>;

	/**
	 * Makes a Hugging Face model (`organization/model-name`) available to the team's software.
	 * Legacy: the backend downloads it before it answers, which can take minutes; call it once at
	 * the end of the wizard, never while the user types.
	 */
	mountHuggingFaceModel(submitter: Submitter, taskId: TaskId, model: string): Promise<void>;

	/** Where to download the ZIP with the GitHub Action for code submissions. No request is made. */
	getActionTemplateUrl(submitter: Submitter, taskId: TaskId): string;
}
