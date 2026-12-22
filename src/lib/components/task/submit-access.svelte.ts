/**
 * What the Submit button of a task offers the viewer (see `SubmitAccess`). It is loaded when the
 * task page opens and again whenever the viewer changes (sign-in, sign-out). The requests only
 * read, so loading them up front is safe; guests cause none at all.
 */
import { createContext } from 'svelte';
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { DataSourceError } from '#lib/data/errors.ts';
import type { SubmissionService, SubmitAccess, TaskId, Viewer } from '#lib/data/index.ts';

export type SubmitAccessStatus =
	{ readonly kind: 'loading' } | { readonly kind: 'failed' } | SubmitAccess;

export type SubmitAccessLoader = (taskId: TaskId, viewer: Viewer) => Promise<SubmitAccess>;

export interface SubmitAccessLoaderDeps {
	/** Pass `getSubmissionService` from `#lib/data`. */
	readonly submissions: () => Promise<SubmissionService>;
	/** Called when the backend says the session has ended, e.g. to update the header. */
	readonly onsignedout?: () => void;
}

export function createSubmitAccessLoader({
	submissions,
	onsignedout
}: SubmitAccessLoaderDeps): SubmitAccessLoader {
	return async (taskId, viewer) => {
		if (viewer.kind === 'guest') return { kind: 'signed-out' };
		try {
			return await (await submissions()).getSubmitAccess(taskId);
		} catch (reason) {
			if (!(reason instanceof DataSourceError && reason.kind === 'unauthorized')) throw reason;
			onsignedout?.();
			return { kind: 'signed-out' };
		}
	};
}

export class SubmitAccessState {
	status: SubmitAccessStatus = $state({ kind: 'loading' });
	/** Grows with every submission made on the task page, so that views of them load again. */
	submissionCount = $state(0);

	readonly #load: SubmitAccessLoader;
	#last: { taskId: TaskId; viewer: Viewer } | undefined;
	#request = 0;

	constructor(load: SubmitAccessLoader) {
		this.#load = load;
	}

	/** Loads the access of `viewer` to the task. An answer for an earlier call is dropped. */
	async load(taskId: TaskId, viewer: Viewer): Promise<void> {
		const request = ++this.#request;
		this.#last = { taskId, viewer };
		this.status = { kind: 'loading' };
		let status: SubmitAccessStatus;
		try {
			status = await this.#load(taskId, viewer);
		} catch (reason) {
			console.error('Could not check how you can submit to this task:', reason);
			status = { kind: 'failed' };
		}
		if (request === this.#request) this.status = status;
	}

	/** Something was submitted on the task page. */
	submitted(): void {
		this.submissionCount += 1;
	}

	/** Loads the last task and viewer again, after a failure. */
	retry(): Promise<void> {
		return this.#last ? this.load(this.#last.taskId, this.#last.viewer) : Promise.resolve();
	}
}

/**
 * The access of the viewer to the open task, shared by the task's layout with its views (e.g. the
 * team's Submissions area), so it is loaded once.
 */
export const [getSubmitAccessState, setSubmitAccessState] = createContext<SubmitAccessState>();
