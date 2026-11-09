import { describe, expect, it } from 'vitest';
import { differOnlyInYear } from './series.ts';

describe('differOnlyInYear', () => {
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
		['Argument Retrieval 2023/24', 'argument retrieval 2025']
	])('treats "%s" and "%s" as editions of one task', (a, b) => {
		expect(differOnlyInYear(a, b)).toBe(true);
	});

	it.each([
		// Different tasks.
		[
			'Generative AI Authorship Verification PAN@CLEF 2025',
			'Generative Plagiarism Detection PAN@CLEF 2025'
		],
		// Same name: not a different year.
		['Touché 2020', 'Touché 2020'],
		['Clickbait Detection', 'Clickbait Detection'],
		// Only one has a year.
		['Clickbait Detection', 'Clickbait Detection 2017'],
		// Numbers that are not years.
		['Task 2', 'Task 3']
	])('keeps "%s" and "%s" apart', (a, b) => {
		expect(differOnlyInYear(a, b)).toBe(false);
	});
});
