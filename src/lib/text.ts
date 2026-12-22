/** Comparing text the way people type it: without case, accents and punctuation. */

/** Lower-cases and strips diacritics, so "touche" finds "Touché". */
export function normalize(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** More words than this do not narrow a search any further, but cost time. */
const MAX_WORDS = 12;

/**
 * The words of a text, normalized and each once. Punctuation separates them, so `image-search`
 * and "Image Search" are the same.
 */
export function wordsOf(text: string): string[] {
	const words = normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
	return [...new Set(words)].slice(0, MAX_WORDS);
}

export interface TextRange {
	readonly start: number;
	readonly end: number;
}

/**
 * Where the `words` (from `wordsOf`) occur in `text`, in order and without overlaps. Beginnings of
 * words count more: only if a word begins none, it is found inside of others.
 */
export function findWords(text: string, words: readonly string[]): TextRange[] {
	// Normalizing changes the length ("é" is two characters, then one), so every normalized
	// character remembers where it came from.
	let folded = '';
	const origin: number[] = [];
	let index = 0;
	for (const character of text) {
		for (const unit of normalize(character)) {
			folded += unit;
			for (let i = 0; i < unit.length; i++) origin.push(index);
		}
		index += character.length;
	}
	origin.push(text.length);

	const ranges = words.flatMap((word) => {
		const found: number[] = [];
		for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) {
			found.push(at);
		}
		const beginnings = found.filter((at) => at === 0 || !/[\p{L}\p{N}]/u.test(folded[at - 1]));
		return (beginnings.length > 0 ? beginnings : found).map((at) => ({
			start: origin[at],
			end: origin[at + word.length]
		}));
	});

	const merged: { start: number; end: number }[] = [];
	for (const range of ranges.sort((a, b) => a.start - b.start || a.end - b.end)) {
		const last = merged.at(-1);
		if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
		else merged.push({ ...range });
	}
	return merged;
}

/** The part of a long text around the first of the `words`; `undefined` if it has none of them. */
export function excerptAround(
	text: string,
	words: readonly string[],
	maxLength = 180
): string | undefined {
	const first = findWords(text, words).at(0);
	if (!first) return undefined;
	if (text.length <= maxLength) return text;

	// Some context before the word, and no cut inside of one.
	let start = Math.max(0, Math.min(first.start - maxLength / 3, text.length - maxLength));
	if (start > 0) start = Math.min(first.start, text.indexOf(' ', start) + 1 || first.start);
	let end = Math.min(text.length, start + maxLength);
	if (end < text.length) end = Math.max(first.end, text.lastIndexOf(' ', end));
	return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}
