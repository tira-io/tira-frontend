/**
 * Converts the small HTML subset of TIRA descriptions (`<p>`, `<br>`, `<a href>`) into `RichText`.
 * Everything else is reduced to its text. The result is rendered as text by Svelte, so markup in
 * the input can never become HTML in the page; links are kept only with http(s) URLs.
 */
import type { Paragraph, RichText, TextSpan } from '../model.ts';
import { httpUrlOrUndefined } from './normalize.ts';

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' '
};

function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
		if (code[0] === '#') {
			const point =
				code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
			return Number.isInteger(point) && point > 0 && point <= 0x10ffff
				? String.fromCodePoint(point)
				: entity;
		}
		return ENTITIES[code.toLowerCase()] ?? entity;
	});
}

/** Tags that end a paragraph. */
const BLOCK = /^(p|div|br|li|ul|ol|h[1-6]|blockquote|pre|tr|table)$/;

export function htmlToRichText(html: string): RichText {
	const paragraphs: Paragraph[] = [];
	let spans: TextSpan[] = [];
	let href: string | undefined;

	const flush = () => {
		const trimmed = trimParagraph(spans);
		if (trimmed.length > 0) paragraphs.push(trimmed);
		spans = [];
	};
	const addText = (raw: string) => {
		const text = decodeEntities(raw).replace(/\s+/g, ' ');
		if (!text) return;
		const last = spans.at(-1);
		if (last && last.href === href) spans[spans.length - 1] = { ...last, text: last.text + text };
		else spans.push(href ? { text, href } : { text });
	};

	// Comments and the content of script/style never become text.
	const cleaned = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '');
	const tag = /<\s*(\/?)\s*([a-z][a-z0-9]*)\b([^>]*)>/gi;
	let index = 0;
	for (const match of cleaned.matchAll(tag)) {
		addText(cleaned.slice(index, match.index));
		index = match.index + match[0].length;
		const [, closing, rawName, attributes] = match;
		const name = rawName.toLowerCase();
		if (BLOCK.test(name)) flush();
		else if (name === 'a') {
			href = closing
				? undefined
				: httpUrlOrUndefined(decodeEntities(attribute(attributes, 'href') ?? ''));
		}
	}
	addText(cleaned.slice(index));
	flush();
	return paragraphs;
}

/** `[text](https://…)`, also with a title or `<…>` around the URL. */
const MARKDOWN_LINK = /\[([^\]]+)\]\(\s*<?([^\s<>")]+)>?[^)]*\)/g;

/**
 * Converts the Markdown of v1 descriptions: links, paragraphs, and the HTML that Markdown allows. Any
 * other markup stays as it was written, which reads well enough for the few that use it.
 */
export function markdownToRichText(markdown: string): RichText {
	return htmlToRichText(
		markdown.replace(MARKDOWN_LINK, '<a href="$2">$1</a>').replace(/\n\s*\n/g, '<br>')
	);
}

/** Plain text with blank lines between paragraphs, e.g. from a data file, as `RichText`. */
export function plainTextToRichText(text: string): RichText {
	return text
		.split(/\n\s*\n/)
		.map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
		.filter(Boolean)
		.map((paragraph) => [{ text: paragraph }]);
}

function attribute(attributes: string, name: string): string | undefined {
	const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(
		attributes
	);
	return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

function trimParagraph(spans: TextSpan[]): Paragraph {
	const result = spans.map((span) => ({ ...span }));
	if (result.length > 0) result[0] = { ...result[0], text: result[0].text.trimStart() };
	if (result.length > 0) {
		const last = result.length - 1;
		result[last] = { ...result[last], text: result[last].text.trimEnd() };
	}
	return result.filter((span) => span.text !== '');
}
