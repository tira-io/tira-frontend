/**
 * Embedding a chart on another website: the query of the embed page and the `<iframe>` code that
 * people copy. Only `/embed/…` pages may be framed by other sites. They
 * load public data without the session and have no actions.
 */
import type { ChartKind } from '#lib/leaderboard/compare.ts';

/** Heights offered for the frame, in px; its width is always that of the embedding page's column. */
export const EMBED_HEIGHTS = [
	{ key: 'small', label: 'Small', height: 440 },
	{ key: 'medium', label: 'Medium', height: 520 },
	{ key: 'large', label: 'Large', height: 640 }
] as const;
export type EmbedHeight = (typeof EMBED_HEIGHTS)[number]['key'];

export interface ChartQuery {
	readonly systems: readonly string[];
	readonly kind: ChartKind;
	readonly family?: string;
}

/** The query of a chart. `family` is kept even when empty, so the plain pair stays chosen. */
export function chartQuery({ systems, kind, family }: ChartQuery): Record<string, string> {
	const query: Record<string, string> = { systems: systems.join(',') };
	if (kind === 'precision-recall') {
		query.chart = kind;
		query.family = family ?? '';
	}
	return query;
}

/** Escapes text for an HTML attribute value in double quotes or for element content. */
export function escapeHtml(text: string): string {
	return text
		.replaceAll('&', '&amp;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;');
}

/**
 * The `<iframe>` element to paste into another page. The sandbox keeps the frame from navigating
 * the embedding page or submitting forms; `allow-same-origin` must stay, otherwise the frame has no
 * origin and the API refuses its requests (CORS).
 */
export function embedSnippet({
	src,
	title,
	height
}: {
	src: string;
	title: string;
	height: number;
}): string {
	const url = new URL(src);
	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		throw new Error(`Not a web address: ${src}`);
	}
	return [
		'<iframe',
		`  src="${escapeHtml(url.href)}"`,
		`  title="${escapeHtml(title)}"`,
		`  width="100%" height="${Math.round(height)}"`,
		'  style="border: 0; max-width: 100%;"',
		'  loading="lazy"',
		'  referrerpolicy="strict-origin-when-cross-origin"',
		'  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"',
		'></iframe>'
	].join('\n');
}
