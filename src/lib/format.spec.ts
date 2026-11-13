import { describe, expect, it } from 'vitest';
import { formatCount } from './format.ts';

describe('formatCount', () => {
	it('separates groups of three digits with a non-breaking space', () => {
		expect(formatCount(7)).toBe('7');
		expect(formatCount(1123)).toBe('1 123');
		expect(formatCount(1234567)).toBe('1 234 567');
	});
});
