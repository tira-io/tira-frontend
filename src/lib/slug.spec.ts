import { describe, expect, it } from 'vitest';
import { slugify } from './slug.ts';

describe('slugify', () => {
	it('lowercases, drops accents and joins words with dashes', () => {
		expect(slugify('Touché: Image Retrieval 2025')).toBe('touche-image-retrieval-2025');
	});

	it('trims dashes at both ends and collapses runs of separators', () => {
		expect(slugify('  --Hello,   World!-- ')).toBe('hello-world');
	});

	it('is empty for a name without letters or digits', () => {
		expect(slugify('★ ☆ !')).toBe('');
	});
});
