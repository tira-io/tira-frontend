import { describe, expect, it } from 'vitest';
import { submissionVerdict, summarizeExecutions } from './submission-status.ts';

describe('summarizeExecutions', () => {
	it('is none without runs', () => {
		expect(summarizeExecutions([]).status).toBe('none');
	});

	it('succeeds only if every run is valid', () => {
		expect(summarizeExecutions([{ review: 'valid' }, { review: 'valid' }])).toMatchObject({
			status: 'succeeded',
			valid: 2,
			pending: 0
		});
	});

	it('is pending while runs await review, and problems once one is invalid', () => {
		const runs = [{ review: 'valid' }, { review: 'unreviewed' }] as const;
		expect(summarizeExecutions(runs)).toMatchObject({ status: 'pending', pending: 1 });
		expect(summarizeExecutions([...runs, { review: 'invalid' }])).toMatchObject({
			status: 'problems',
			invalid: 1
		});
	});
});

describe('submissionVerdict', () => {
	const done = summarizeExecutions([{ review: 'valid' }]);
	const open = summarizeExecutions([{ review: 'valid' }, { review: 'unreviewed' }]);
	const none = summarizeExecutions([]);

	it('is valid when reviewed and every run is valid', () => {
		expect(submissionVerdict(true, done)).toBe('valid');
	});

	it('stays in progress while something is open but nothing is wrong', () => {
		expect(submissionVerdict(true, open)).toBe('in-progress');
		expect(submissionVerdict(false, done)).toBe('in-progress');
		expect(submissionVerdict(false, none)).toBe('in-progress');
	});

	it('has potential problems after an invalid run or a rejection by an organizer', () => {
		const invalid = summarizeExecutions([{ review: 'valid' }, { review: 'invalid' }]);
		expect(submissionVerdict(true, invalid)).toBe('problems');
		expect(submissionVerdict(true, done, { code: 'approved', execution: 'rejected' })).toBe(
			'problems'
		);
	});
});
