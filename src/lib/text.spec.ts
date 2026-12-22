import { describe, expect, it } from 'vitest';
import { excerptAround, findWords, wordsOf } from './text.ts';

describe('wordsOf', () => {
	it('ignores case, accents, punctuation and repetitions', () => {
		expect(wordsOf('  Touché: Image-Search/image 2024 ')).toEqual([
			'touche',
			'image',
			'search',
			'2024'
		]);
	});

	it('is empty without letters and digits', () => {
		expect(wordsOf(' -- ?! ')).toEqual([]);
	});
});

describe('findWords', () => {
	const marked = (text: string, query: string) =>
		findWords(text, wordsOf(query)).map(({ start, end }) => text.slice(start, end));

	it('finds the original text, also where normalizing changes its length', () => {
		expect(marked('Die Touché-Aufgabe', 'touche aufgabe')).toEqual(['Touché', 'Aufgabe']);
		expect(marked('Die Touche\u0301 Aufgabe', 'touche')).toEqual(['Touche\u0301']);
		expect(marked('😀 Zürich', 'zurich')).toEqual(['Zürich']);
	});

	it('prefers beginnings of words to matches inside of them', () => {
		expect(marked('Retrieval at TREC', 'tr')).toEqual(['TR']);
		expect(marked('ClueWeb12', '12')).toEqual(['12']);
	});

	it('merges overlapping matches', () => {
		expect(marked('retrieval', 'retr retrieval')).toEqual(['retrieval']);
	});
});

describe('excerptAround', () => {
	it('shows the text around the match, without cutting words', () => {
		const text = `${'lorem ipsum '.repeat(30)}needle ${'dolor sit '.repeat(30)}`.trim();
		const excerpt = excerptAround(text, ['needle'], 80);

		expect(excerpt).toMatch(/^…(lorem|ipsum) .*needle.* (dolor|sit)…$/);
		expect(excerpt!.length).toBeLessThanOrEqual(82);
	});

	it('is the whole text if it is short, and nothing without a match', () => {
		expect(excerptAround('A needle.', ['needle'])).toBe('A needle.');
		expect(excerptAround('Hay.', ['needle'])).toBeUndefined();
	});
});
