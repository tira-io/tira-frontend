import type { TaskId } from './model.ts';

/** The signed-in user, acting for one of their teams. */
export interface Submitter {
	readonly userId: string;
	/** The team (legacy: "VM") the user submits for. Whatever the user does, it is done for this team. */
	readonly teamId: string;
}

/**
 * Whether and as which team the viewer can submit to a task, i.e. what the task's Submit button
 * offers:
 * - `signed-out`: sign in first.
 * - `teams`: submit as one of these teams; with several, the user picks one. On a task without
 *   registration, a user without a team submits as their own team `<username>-default`.
 * - `register`: signed in, but the task only accepts registered teams and the user has none yet.
 */
export type SubmitAccess =
	| { readonly kind: 'signed-out' }
	| {
			readonly kind: 'teams';
			readonly userId: string;
			readonly teamIds: readonly [string, ...string[]];
	  }
	| { readonly kind: 'register'; readonly userId: string };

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
	/** The group to add the run to. Without it, the run gets a group of its own, named like it. */
	readonly groupId?: string;
	readonly datasetId: string;
	/** One file, or a ZIP with all files of the run, which TIRA unpacks. */
	readonly file: Blob;
	readonly displayName?: string;
	readonly description?: string;
	/** Answers to the form of the task that describes a run (`SubmissionOptions.runFields`). */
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
	/** What the viewer can do on the task's Submit button. Only reads; changes nothing. */
	getSubmitAccess(taskId: TaskId): Promise<SubmitAccess>;

	/**
	 * The token of the TIRA client for the submitter's team. The backend creates it on first use,
	 * so ask for it when the user reveals or copies it, not when the wizard opens.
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
