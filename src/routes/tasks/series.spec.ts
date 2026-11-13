import { describe, expect, it } from 'vitest';
import { isEditionOf, repeatedPart } from './series.ts';

describe('isEditionOf', () => {
	it.each([
		[
			'Generative AI Authorship Verification PAN@CLEF 2025',
			'Generative AI Authorship Verification PAN@CLEF 2026'
		],
		['Touché 2020', 'Touché 2021'],
		[
			'Clickbait Challenge at SemEval 2022 - Spoiling',
			'Clickbait Challenge at SemEval 2023 - Spoiling'
		],
		['Argument Retrieval 2023-2024', 'Argument Retrieval 2024-2025'],
		['Argument Retrieval 2023/24', 'argument retrieval 2025'],
		// Two tasks of the same edition.
		['Touché 2020', 'Touché 2020']
	])('treats "%s" and "%s" as editions of one task', (a, b) => {
		expect(isEditionOf(b, a)).toBe(true);
	});

	it.each([
		// Different tasks.
		[
			'Generative AI Authorship Verification PAN@CLEF 2025',
			'Generative Plagiarism Detection PAN@CLEF 2025'
		],
		// No year, so no edition.
		['Clickbait Detection', 'Clickbait Detection'],
		// Only one has a year.
		['Clickbait Detection', 'Clickbait Detection 2017'],
		// Numbers that are not years.
		['Task 2', 'Task 3']
	])('keeps "%s" and "%s" apart', (a, b) => {
		expect(isEditionOf(b, a)).toBe(false);
	});
});

describe('repeatedPart', () => {
	it('is the name up to the year for a further edition', () => {
		expect(repeatedPart('Touché 2021', 'Touché 2020')).toBe('Touché ');
		expect(
			repeatedPart(
				'Clickbait Challenge at SemEval 2023 - Spoiling',
				'Clickbait Challenge at SemEval 2022 - Spoiling'
			)
		).toBe('Clickbait Challenge at SemEval ');
	});

	it('is undefined for the first row and for a new task', () => {
		expect(repeatedPart('Touché 2021', undefined)).toBeUndefined();
		expect(repeatedPart('Touché 2021', 'Archive Query Log 2021')).toBeUndefined();
	});
});
