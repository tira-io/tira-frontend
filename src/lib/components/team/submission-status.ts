import type { HumanReviewStatus, ReviewState } from '#lib/data/model.ts';

/** What the runs of a submission say about whether it works. */
export type ExecutionStatus = 'none' | 'succeeded' | 'problems' | 'pending';

export interface ExecutionSummary {
	readonly status: ExecutionStatus;
	readonly total: number;
	readonly valid: number;
	readonly invalid: number;
	/** Runs no organizer has reviewed yet. */
	readonly pending: number;
}

export function summarizeExecutions(runs: readonly { readonly review: ReviewState }[]) {
	const valid = runs.filter(({ review }) => review === 'valid').length;
	const invalid = runs.filter(({ review }) => review === 'invalid').length;
	const pending = runs.length - valid - invalid;
	const status: ExecutionStatus =
		runs.length === 0 ? 'none' : invalid > 0 ? 'problems' : pending > 0 ? 'pending' : 'succeeded';
	return { status, total: runs.length, valid, invalid, pending } satisfies ExecutionSummary;
}

/** How well the submission does overall, from the review and the executions. */
export type SubmissionVerdict = 'valid' | 'problems' | 'in-progress';

/**
 * Problems come first: an organizer rejected the code or its execution, or a run was reviewed as
 * invalid. Valid needs the automatic or human review to pass (`released`) and every run valid;
 * until then it is in progress.
 */
export function submissionVerdict(
	released: boolean,
	executions: ExecutionSummary,
	human?: { readonly code: HumanReviewStatus; readonly execution: HumanReviewStatus }
): SubmissionVerdict {
	if (human?.code === 'rejected' || human?.execution === 'rejected') return 'problems';
	if (executions.invalid > 0) return 'problems';
	if (released && executions.status === 'succeeded') return 'valid';
	return 'in-progress';
}
