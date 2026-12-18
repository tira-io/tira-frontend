import { describe, expect, it } from 'vitest';
import { formatCount, formatDateTime, formatDayRange, formatDuration } from './format.ts';

describe('formatCount', () => {
	it('separates groups of three digits with a non-breaking space', () => {
		expect(formatCount(7)).toBe('7');
		expect(formatCount(1123)).toBe('1 123');
		expect(formatCount(1234567)).toBe('1 234 567');
	});
});

describe('formatDateTime', () => {
	it('formats a date and time', () => {
		// Newer ICU versions put a narrow no-break space before PM.
		expect(formatDateTime('2025-03-04T14:05:00')).toMatch(/^Mar 4, 2025, 2:05\sPM$/);
	});

	it('keeps a text that is no date as it is', () => {
		expect(formatDateTime('soon')).toBe('soon');
	});
});

describe('formatDayRange', () => {
	it.each([
		['2026-09-21', '2026-09-24', 'Sep 21–24, 2026'],
		['2026-09-28', '2026-10-02', 'Sep 28 – Oct 2, 2026'],
		['2026-07-18', '2026-07-18', 'Jul 18, 2026']
	])('shows %s to %s as %s', (start, end, text) => {
		expect(formatDayRange({ start, end }).replace(/[\u2009\u202f\u00a0]/g, ' ')).toBe(text);
	});
});

describe('formatDuration', () => {
	it.each([
		[0, '0 s'],
		[45, '45 s'],
		[125, '2 min 5 s'],
		[3_600, '1 h 0 min'],
		[7_500, '2 h 5 min'],
		[3 * 86_400 + 4 * 3_600 + 59, '3 d 4 h']
	])('shows %i seconds as %s', (seconds, text) => {
		expect(formatDuration(seconds)).toBe(text);
	});
});
