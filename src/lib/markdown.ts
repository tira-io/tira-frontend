/**
 * A small, safe Markdown subset for messages that people write to each other (e.g. organizers to a
 * team): paragraphs, `#` headings, `-`/`*` and `1.` lists, and `**bold**`, `*italic*`, `` `code` ``
 * and links. The result is a tree of plain text for Svelte to render, never HTML, so markup in the
 * input cannot end up in the page; links are kept only with http(s) URLs.
 */
export type Inline =
	| { readonly kind: 'text' | 'strong' | 'em' | 'code'; readonly text: string }
	| { readonly kind: 'link'; readonly text: string; readonly href: string };

export type Block =
	| { readonly kind: 'paragraph' | 'heading'; readonly inline: readonly Inline[] }
	| { readonly kind: 'list'; readonly ordered: boolean; readonly items: readonly Inline[][] };

const INLINE =
	/`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|\b_([^_\s][^_]*)_\b|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]*[^\s<.,;:!?)])/g;

export function parseInline(text: string): Inline[] {
	const result: Inline[] = [];
	let index = 0;
	for (const match of text.matchAll(INLINE)) {
		if (match.index > index) result.push({ kind: 'text', text: text.slice(index, match.index) });
		const [, code, strong, strongUnderscore, em, emUnderscore, label, href, bare] = match;
		if (code) result.push({ kind: 'code', text: code });
		else if (strong || strongUnderscore) {
			result.push({ kind: 'strong', text: strong ?? strongUnderscore });
		} else if (em || emUnderscore) result.push({ kind: 'em', text: em ?? emUnderscore });
		else if (href) result.push({ kind: 'link', text: label, href });
		else result.push({ kind: 'link', text: bare, href: bare });
		index = match.index + match[0].length;
	}
	if (index < text.length) result.push({ kind: 'text', text: text.slice(index) });
	return result;
}

const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;

export function parseMarkdown(markdown: string): Block[] {
	const blocks: Block[] = [];
	let paragraph: string[] = [];
	let list: { ordered: boolean; items: Inline[][] } | undefined;

	const flush = () => {
		if (paragraph.length > 0) {
			blocks.push({ kind: 'paragraph', inline: parseInline(paragraph.join(' ')) });
		}
		if (list) blocks.push({ kind: 'list', ...list });
		paragraph = [];
		list = undefined;
	};

	for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
		const bullet = BULLET.exec(line);
		const numbered = bullet ? null : NUMBERED.exec(line);
		const heading = HEADING.exec(line);
		if (!line.trim()) flush();
		else if (heading) {
			flush();
			blocks.push({ kind: 'heading', inline: parseInline(heading[1]) });
		} else if (bullet || numbered) {
			const ordered = !!numbered;
			if (list?.ordered !== ordered) {
				flush();
				list = { ordered, items: [] };
			}
			list?.items.push(parseInline((bullet ?? numbered)?.[1] ?? ''));
		} else if (list) {
			// A line that continues the last list item.
			list.items[list.items.length - 1].push(...parseInline(' ' + line.trim()));
		} else paragraph.push(line.trim());
	}
	flush();
	return blocks;
}
