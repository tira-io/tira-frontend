import { describe, expect, it } from 'vitest';
import type { UploadField } from '#lib/data/model.ts';
import { DEFAULT_RUN_FIELDS } from '#lib/data/submission-options.ts';
import {
	answerError,
	emptyAnswers,
	firstAnswerError,
	runNameOf,
	shortLabel
} from './run-fields.ts';

const field = (overrides: Partial<UploadField> = {}): UploadField => ({
	name: 'f',
	label: 'Field',
	type: 'text',
	required: true,
	...overrides
});

describe('answerError', () => {
	it.each([
		[field(), '  ', 'Fill in "Field".'],
		[field({ type: 'select' }), '', 'Choose an option for "Field".'],
		[field({ required: false }), '', undefined],
		[field(), 'x', undefined],
		[field({ type: 'number' }), 'three', '"Field" must be a number.'],
		[field({ type: 'number' }), '2.5', undefined],
		[field({ minLength: 3 }), 'ab', '"Field" needs at least 3 characters.'],
		[field({ minLength: 3, maxLength: 5 }), 'abcdef', '"Field" must have 3 to 5 characters.'],
		[field({ minLength: 3, maxLength: 5 }), 'abcde', undefined]
	])('%#: checks %o with %j', (asked, answer, error) => {
		expect(answerError(asked, answer)).toBe(error);
	});

	it('reports the first problem of a form', () => {
		const answers = emptyAnswers(DEFAULT_RUN_FIELDS);
		expect(answers).toEqual({ run_id: '', description: '' });
		expect(firstAnswerError(DEFAULT_RUN_FIELDS, answers)).toBe('Fill in "Name of your run".');
		answers.run_id = 'bm25';
		expect(firstAnswerError(DEFAULT_RUN_FIELDS, answers)).toBe('Fill in "Description".');
		answers.description = 'BM25 with defaults';
		expect(firstAnswerError(DEFAULT_RUN_FIELDS, answers)).toBeUndefined();
	});
});

it('shortens questions that do not fit into a field', () => {
	const question = 'Did you use large language models in your approach?';
	expect(shortLabel('Run ID')).toBe('Run ID');
	expect(shortLabel(question)).toBe('Did you use large language models in yo…');
	expect(answerError(field({ label: question }), '')).toBe(
		'Fill in "Did you use large language models in yo…".'
	);
});

describe('runNameOf', () => {
	const fields = [
		field({ name: 'team' }),
		field({ name: 'run_id' }),
		field({ name: 'display_name' })
	];

	it('prefers the run ID, then the display name, then the first answer', () => {
		expect(runNameOf(fields, { team: 'a', run_id: ' b ', display_name: 'c' })).toBe('b');
		expect(runNameOf(fields, { team: 'a', run_id: '', display_name: 'c' })).toBe('c');
		expect(runNameOf(fields, { team: 'a', run_id: '', display_name: '' })).toBe('a');
		expect(runNameOf(fields, {})).toBe('');
	});
});
