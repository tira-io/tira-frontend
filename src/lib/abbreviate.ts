/**
 * The one place that decides how text is abbreviated. Text is always shortened in the middle, never
 * at the end: names that look alike (`…-panclef-2025` / `…-2026`, `…docs_judged`) differ at the
 * end, so the end must stay readable, while the start says what the text is.
 *
 * - Text of the DOM: render `Abbreviated.svelte`, which lets the browser pick the cut.
 * - Text as a string (SVG, messages): `abbreviateMiddle`.
 */

export const ELLIPSIS = '…';

/** How much of the kept characters belong to the start. */
const HEAD_SHARE = 0.4;

/**
 * `text` with its middle replaced by an ellipsis, so the result has at most `maxLength` characters.
 * Text that fits is returned as it is.
 */
export function abbreviateMiddle(text: string, maxLength: number): string {
	if (text.length <= maxLength) return text;
	const keep = Math.max(0, Math.floor(maxLength) - ELLIPSIS.length);
	const head = Math.ceil(keep * HEAD_SHARE);
	const tail = keep - head;
	return `${text.slice(0, head)}${ELLIPSIS}${tail > 0 ? text.slice(text.length - tail) : ''}`;
}

/**
 * Splits text for a display that shortens it with CSS: the `head` may be cut by "…", the `tail`
 * always stays visible. The tail holds whole words, at most `maxTail` characters: it starts at a
 * hyphen (`-panclef-2026`) or at a space (` Challenge 2026`). Short text is not split.
 */
export function splitForAbbreviation(text: string, maxTail = 14): { head: string; tail: string } {
	if (text.length <= maxTail * 2) return { head: text, tail: '' };
	let cut = -1;
	for (let index = text.length - maxTail; index < text.length - 1; index++) {
		if (text[index] === '-') {
			cut = index;
			break;
		}
		if (/\s/.test(text[index])) {
			cut = index;
			break;
		}
	}
	// No word boundary near the end: keep a fixed number of characters.
	if (cut < 0) cut = text.length - Math.ceil(maxTail / 2);
	return { head: text.slice(0, cut), tail: text.slice(cut) };
}
