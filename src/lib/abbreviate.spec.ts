import { describe, expect, it } from 'vitest';
import { abbreviateMiddle, splitForAbbreviation } from './abbreviate.ts';

describe('abbreviateMiddle', () => {
	it('returns text that fits as it is', () => {
		expect(abbreviateMiddle('short', 5)).toBe('short');
	});

	it('replaces the middle, so the start and the end stay', () => {
		const result = abbreviateMiddle('intermediate measure_number_11', 10);
		expect(result).toBe('inte…er_11');
		expect(result).toHaveLength(10);
	});

	it('keeps similar names apart by their end', () => {
		expect(abbreviateMiddle('measure_number_11', 9)).not.toBe(
			abbreviateMiddle('measure_number_12', 9)
		);
	});

	it('shows only the ellipsis if there is no room for more', () => {
		expect(abbreviateMiddle('abcdef', 1)).toBe('…');
		expect(abbreviateMiddle('abcdef', 0)).toBe('…');
	});
});

describe('splitForAbbreviation', () => {
	it('keeps the distinguishing end of a long text as whole words', () => {
		expect(splitForAbbreviation('generative-ai-authorship-verification-panclef-2026')).toEqual({
			head: 'generative-ai-authorship-verification',
			tail: '-panclef-2026'
		});
	});

	it('starts the tail at a space, so it holds whole words', () => {
		expect(splitForAbbreviation('Generative AI Authorship Verification at PAN 2026')).toEqual({
			head: 'Generative AI Authorship Verification',
			tail: ' at PAN 2026'
		});
	});

	it('does not split short text', () => {
		expect(splitForAbbreviation('author-profiling')).toEqual({
			head: 'author-profiling',
			tail: ''
		});
	});

	it('keeps a few characters if there is no hyphen near the end', () => {
		const text = 'valueeval-at-semeval-2023-humanvaluedetectionextended';
		const { head, tail } = splitForAbbreviation(text);
		expect(head + tail).toBe(text);
		expect(tail).toBe('xtended');
	});
});
