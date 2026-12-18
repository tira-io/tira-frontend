/**
 * The card layout of a table: on phones every row is shown as a card that is built from the
 * columns, so each table gets it without extra markup.
 *
 * ┌────────────────────────────────────┐
 * │ Title (the link of the row)        │
 * │ Description, one line…           › │
 * │ Line label  value                  │
 * │ [Badge]  12 submissions  3 datasets│
 * └────────────────────────────────────┘
 */
import { formatCount } from '#lib/format.ts';
import type { CardRole, Column } from './types.ts';

export interface CardLayout<T> {
	readonly title: Column<T> | undefined;
	/** Shown as "label value" below the title. */
	readonly lines: Column<T>[];
	/** Badges and counts, in column order, in the last row of the card. */
	readonly meta: Column<T>[];
	/** The columns of `meta` shown as counts; the others are badges. */
	readonly counts: ReadonlySet<Column<T>>;
}

export function cardRole<T>(column: Column<T>, index: number): CardRole {
	if (column.card) return column.card;
	if (column.hidden) return 'hidden';
	if (column.type === 'enum') return 'badge';
	if (column.type === 'number') return 'count';
	return index === 0 ? 'title' : 'line';
}

export function cardLayout<T>(columns: readonly Column<T>[]): CardLayout<T> {
	const roles = columns.map((column, index) => ({ column, role: cardRole(column, index) }));
	const of = (...wanted: CardRole[]) =>
		roles.filter(({ role }) => wanted.includes(role)).map(({ column }) => column);
	return {
		title: of('title')[0],
		lines: of('line'),
		meta: of('badge', 'count'),
		counts: new Set(of('count'))
	};
}

/** `{ number: "29", noun: "datasets" }`: the column label in lower case, singular for one. */
export function countParts(label: string, count: number): { number: string; noun: string } {
	const plural = label.toLowerCase();
	const noun = count === 1 && plural.endsWith('s') ? plural.slice(0, -1) : plural;
	return { number: formatCount(count), noun };
}
