import type { AnonymousSubmission, ClaimTarget, RunMetadata, UploadGroupId } from './model.ts';
import type { Submitter } from './submission-service.ts';

/**
 * Run files uploaded with the TIRA client without signing in (`tira-cli upload --anonymous`),
 * and claiming them for a team. Whoever knows the secret ID of an upload can see and claim it, so
 * the ID never goes into logs, analytics or the page title.
 *
 * Every method rejects with a `DataSourceError`. Implemented once per backend (legacy API, v1 API,
 * demo), selected with `getAnonymousSubmissionService()`.
 */
export interface AnonymousSubmissionService {
	/** `undefined` if there is no upload with this ID. */
	getSubmission(id: string): Promise<AnonymousSubmission | undefined>;

	/** The `ir_metadata` document `name` of the upload; `undefined` if it has none. */
	getMetadata(id: string, name: string): Promise<RunMetadata | undefined>;

	/**
	 * Assigns the upload to the submitter's team, in an existing or a new upload group, and resolves
	 * to the group. Signed-in users only.
	 */
	claim(submitter: Submitter, id: string, target: ClaimTarget): Promise<UploadGroupId>;

	/** Where to download the upload as a ZIP. No request is made. */
	getDownloadUrl(id: string): string;

	/** Where the uploaded Jupyter notebook is shown as HTML; `undefined` if it has none. No request. */
	getNotebookUrl(submission: AnonymousSubmission): string | undefined;
}
