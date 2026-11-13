import { describe, expect, it } from 'vitest';
import { splitForPill } from './pill-text.ts';

describe('splitForPill', () => {
	it('keeps the distinguishing end of a long ID as whole words', () => {
		expect(splitForPill('generative-ai-authorship-verification-panclef-2026')).toEqual({
			head: 'generative-ai-authorship-verification',
			tail: '-panclef-2026'
		});
	});

	it('does not split short IDs', () => {
		expect(splitForPill('author-profiling')).toEqual({ head: 'author-profiling', tail: '' });
	});

	it('keeps a few characters if there is no hyphen near the end', () => {
		const id = 'valueeval-at-semeval-2023-humanvaluedetectionextended';
		const { head, tail } = splitForPill(id);
		expect(head + tail).toBe(id);
		expect(tail).toBe('xtended');
	});
});
