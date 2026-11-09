import { describe, expect, it } from 'vitest';
import { formatBytes } from './format.ts';

describe('formatBytes', () => {
	it.each([
		[0, '0 bytes'],
		[1, '1 byte'],
		[999, '999 bytes'],
		[40_649, '40.6 KB (40,649 bytes)'],
		[5_051, '5.1 KB (5,051 bytes)'],
		[123_456_789, '123 MB (123,456,789 bytes)'],
		[2_500_000_000, '2.5 GB (2,500,000,000 bytes)']
	])('formats %d bytes as %s', (bytes, text) => {
		expect(formatBytes(bytes)).toBe(text);
	});
});
