import { describe, expect, it } from 'vitest';
import type { RunReview } from '#lib/data/model.ts';
import { reviewInputFrom, reviewOutcome, reviewProblem } from './review-form.ts';

const unreviewed: RunReview = {
	state: 'unreviewed',
	noErrors: false,
	missingOutput: false,
	extraneousOutput: false,
	invalidOutput: false,
	hasErrorOutput: false,
	otherErrors: false,
	comment: '',
	published: false,
	blinded: false
};

describe('reviewInputFrom', () => {
	it('starts an unreviewed run as "No errors", like the old form', () => {
		expect(reviewInputFrom(unreviewed)).toEqual({
			noErrors: true,
			outputError: false,
			softwareError: false,
			comment: ''
		});
	});

	it('summarizes the stored errors in the two flags', () => {
		expect(
			reviewInputFrom({
				...unreviewed,
				state: 'invalid',
				missingOutput: true,
				otherErrors: true,
				comment: 'No run.txt'
			})
		).toEqual({ noErrors: false, outputError: true, softwareError: true, comment: 'No run.txt' });
	});
});

describe('reviewProblem', () => {
	const input = { noErrors: true, outputError: false, softwareError: false, comment: '' };

	it('accepts "No errors" alone, and errors without it', () => {
		expect(reviewProblem(input)).toBeUndefined();
		expect(reviewProblem({ ...input, noErrors: false, softwareError: true })).toBeUndefined();
		expect(reviewProblem({ ...input, noErrors: false, comment: 'see mail' })).toBeUndefined();
	});

	it('refuses "No errors" together with an error', () => {
		expect(reviewProblem({ ...input, outputError: true })).toMatch(/cannot have "No errors"/);
		expect(reviewProblem({ ...input, softwareError: true })).toBeDefined();
	});
});

describe('reviewOutcome', () => {
	it('makes a run valid only without errors', () => {
		expect(
			reviewOutcome({ noErrors: true, outputError: false, softwareError: false, comment: '' })
		).toBe('valid');
		expect(
			reviewOutcome({ noErrors: false, outputError: false, softwareError: false, comment: '' })
		).toBe('invalid');
	});
});
