/**
 * Full-text search in lists that are in memory: the search of the sources whose backend has none.
 *
 * An item is found if every word of the query occurs in one of its fields. Its score is the sum
 * over the words: the weight of the best field, higher for a whole word than for the beginning of
 * one, and lowest inside of a word. The query as a phrase in the title counts extra, most if it is
 * the title.
 */
import { normalize, wordsOf } from '#lib/text.ts';

export interface SearchField {
	readonly text: string;
	/** How much a match in this field counts, compared with the others. */
	readonly weight: number;
}

export interface IndexedItem<T> {
	readonly item: T;
	/** ` like this ` : normalized words between single spaces. */
	readonly title: string;
	readonly fields: readonly SearchField[];
}

const WHOLE_WORD = 4;
const WORD_START = 3;
const INSIDE = 1;
/** Above everything the words of a query can add up to. */
const TITLE_IS_QUERY = 1000;
const TITLE_STARTS_WITH_QUERY = 100;
const TITLE_CONTAINS_QUERY = 20;
/** Less than a whole word is worth: "image" means "Image Search" rather than "Imagery". */
const TITLE_STARTS_LIKE_QUERY = 5;

const spaced = (text: string) => ` ${(normalize(text).match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;

/** `title` is what a result is called, and should be one of the `fields` as well. */
export function indexItems<T>(
	items: readonly T[],
	describe: (item: T) => { title: string; fields: readonly SearchField[] }
): IndexedItem<T>[] {
	return items.map((item) => {
		const { title, fields } = describe(item);
		return {
			item,
			title: spaced(title),
			fields: fields.map(({ text, weight }) => ({ text: spaced(text), weight }))
		};
	});
}

/** The matching items, best first; equally good ones in the order of the list. */
export function rank<T>(index: readonly IndexedItem<T>[], query: string): T[] {
	const words = wordsOf(query);
	if (words.length === 0) return [];
	const phrase = words.join(' ');
	return index
		.map((entry) => ({ item: entry.item, score: score(entry, words, phrase) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.map(({ item }) => item);
}

/** 0 if a word does not occur. */
function score(
	{ title, fields }: IndexedItem<unknown>,
	words: readonly string[],
	phrase: string
): number {
	let total = 0;
	for (const word of words) {
		let best = 0;
		for (const { text, weight } of fields) best = Math.max(best, weight * closeness(text, word));
		if (best === 0) return 0;
		total += best;
	}
	if (title === ` ${phrase} `) return total + TITLE_IS_QUERY;
	if (title.startsWith(` ${phrase} `)) return total + TITLE_STARTS_WITH_QUERY;
	if (title.includes(` ${phrase} `)) return total + TITLE_CONTAINS_QUERY;
	return title.startsWith(` ${phrase}`) ? total + TITLE_STARTS_LIKE_QUERY : total;
}

function closeness(text: string, word: string): number {
	if (text.includes(` ${word} `)) return WHOLE_WORD;
	if (text.includes(` ${word}`)) return WORD_START;
	return text.includes(word) ? INSIDE : 0;
}
