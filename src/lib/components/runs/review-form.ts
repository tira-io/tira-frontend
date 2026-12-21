/**
 * The review form of a run: what it starts with, and the input the backend would refuse.
 * Like the old frontend, it has three flags ("No errors", "Output error", "Software error") and
 * a comment; the stored review distinguishes more errors, which the flags summarize.
 */
import type { ReviewInput, RunReview } from '#lib/data/model.ts';

/** The form filled with the stored review. A run without a review starts as "No errors". */
export function reviewInputFrom(review: RunReview): ReviewInput {
	const outputError = review.invalidOutput || review.missingOutput || review.extraneousOutput;
	const softwareError = review.otherErrors;
	return {
		noErrors: review.state === 'unreviewed' ? !outputError && !softwareError : review.noErrors,
		outputError,
		softwareError,
		comment: review.comment
	};
}

/**
 * Why the input cannot be saved; `undefined` if it can. The backend accepts a review that says
 * "no errors" and flags an error at once, but cannot tell then whether the run is valid.
 */
export function reviewProblem(input: ReviewInput): string | undefined {
	if (input.noErrors && (input.outputError || input.softwareError)) {
		return 'A run with errors cannot have "No errors" as well. Uncheck one of them.';
	}
	return undefined;
}

/** The state the run gets with this review, to show before saving. */
export function reviewOutcome(input: ReviewInput): 'valid' | 'invalid' {
	return input.noErrors && !input.outputError && !input.softwareError ? 'valid' : 'invalid';
}
