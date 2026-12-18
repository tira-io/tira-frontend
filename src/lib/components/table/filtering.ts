import type { Column, Filter, Operator, SortState } from './types.ts';

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Lower-cases and strips diacritics, so "touche" finds "Touché". */
export function normalize(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

const NUMBER = String.raw`-?\d+(?:[.,]\d+)?`;
const COMPARISON = new RegExp(String.raw`^(>=|<=|>|<|=)?\s*(${NUMBER})$`);
const RANGE = new RegExp(String.raw`^(${NUMBER})\s*\.\.\s*(${NUMBER})$`);

const COMPARISON_OPERATORS: Record<string, Operator> = {
	'>=': 'gte',
	'<=': 'lte',
	'>': 'gt',
	'<': 'lt',
	'=': 'equals'
};

const OPERATOR_SYMBOLS: Record<Exclude<Operator, 'range' | 'contains'>, string> = {
	equals: '=',
	gt: '>',
	gte: '≥',
	lt: '<',
	lte: '≤'
};

function toNumber(text: string): number {
	return Number(text.replace(',', '.'));
}

function parseNumericQuery(raw: string): { operator: Operator; value: string } | null {
	const range = RANGE.exec(raw);
	if (range) {
		return { operator: 'range', value: `${toNumber(range[1])}..${toNumber(range[2])}` };
	}
	const comparison = COMPARISON.exec(raw);
	if (comparison) {
		return {
			operator: COMPARISON_OPERATORS[comparison[1] ?? '='],
			value: String(toNumber(comparison[2]))
		};
	}
	return null;
}

/**
 * Creates a filter from what the user typed. Returns `null` for empty input.
 * For number columns, `>10`, `<=5`, `=3` and `10..50` become comparisons.
 * `exact` makes an enum column match the whole value instead of a part of it.
 */
export function createFilter<T>(
	column: Column<T> | null,
	raw: string,
	{ exact = false }: { exact?: boolean } = {}
): Filter | null {
	const value = raw.trim();
	if (!value) return null;

	let operator: Operator = exact && column?.type === 'enum' ? 'equals' : 'contains';
	let normalizedValue = value;

	if (column?.type === 'number') {
		const numeric = parseNumericQuery(value);
		if (numeric) ({ operator, value: normalizedValue } = numeric);
	}

	return toFilter(column?.id ?? null, operator, normalizedValue);
}

/** A filter from its parts, e.g. for a control outside the search bar that sets a filter. */
export function toFilter(columnId: string | null, operator: Operator, value: string): Filter {
	return { id: `${columnId ?? '*'}:${operator}:${value}`, columnId, operator, value };
}

/** Adds the filter, or removes it if it is already there. */
export function toggleFilter(filters: readonly Filter[], filter: Filter): Filter[] {
	const others = filters.filter(({ id }) => id !== filter.id);
	return others.length < filters.length ? others : [...others, filter];
}

const OPERATORS: readonly Operator[] = ['contains', 'equals', 'gt', 'gte', 'lt', 'lte', 'range'];
/** `column:operator:value`, split at the first `:operator:`. */
const FILTER_TEXT = new RegExp(`^(.+?):(${OPERATORS.join('|')}):(.*)$`, 's');

/** A filter as text for the URL: its `id`, e.g. `host:equals:PAN` or `*:contains:author`. */
export function serializeFilter(filter: Filter): string {
	return filter.id;
}

/**
 * Reads what `serializeFilter` wrote. Returns `null` for anything that is not a filter of one of
 * the `columns` (a URL can say anything), so a stale or edited link never breaks the table.
 */
export function parseFilter<T>(text: string, columns: Column<T>[]): Filter | null {
	// Column IDs (`measure:micro-f`) and values may contain colons too: the operator between two
	// colons is what separates them.
	const match = FILTER_TEXT.exec(text);
	if (!match) return null;
	const [, columnId, operatorText, value] = match;
	const operator = operatorText as Operator;
	if (!value.trim()) return null;

	if (columnId === '*') return { id: text, columnId: null, operator, value };
	if (!columns.some((column) => column.id === columnId && column.searchable !== false)) return null;
	return { id: text, columnId, operator, value };
}

function squash(text: string): string {
	return normalize(text).replace(/\s+/g, '');
}

/**
 * Finds the column a token like `team` or `micro-f` refers to: an exact match of id or label first,
 * otherwise a label that starts with the token, if that is unambiguous.
 */
export function resolveColumn<T>(columns: Column<T>[], token: string): Column<T> | null {
	const wanted = squash(token);
	if (!wanted) return null;

	const exact = columns.find((c) => squash(c.id) === wanted || squash(c.label) === wanted);
	if (exact) return exact;

	const prefixed = columns.filter((c) => squash(c.label).startsWith(wanted));
	return prefixed.length === 1 ? prefixed[0] : null;
}

/** Splits `column:value` into its parts. Returns `null` if the draft doesn't start with a column. */
export function parseDraft<T>(
	draft: string,
	columns: Column<T>[]
): { column: Column<T>; value: string } | null {
	const separator = draft.indexOf(':');
	if (separator <= 0) return null;

	const column = resolveColumn(columns, draft.slice(0, separator));
	return column ? { column, value: draft.slice(separator + 1).trimStart() } : null;
}

function columnText<T>(column: Column<T>, row: T): string {
	return column.searchText ? column.searchText(row) : String(column.value(row));
}

function containsAllWords(text: string, value: string): boolean {
	const haystack = normalize(text);
	return normalize(value)
		.split(/\s+/)
		.filter(Boolean)
		.every((word) => haystack.includes(word));
}

function matchesNumber(actual: number, operator: Operator, value: string): boolean {
	if (operator === 'range') {
		const [from, to] = value.split('..').map(Number);
		return actual >= Math.min(from, to) && actual <= Math.max(from, to);
	}
	const expected = Number(value);
	switch (operator) {
		case 'gt':
			return actual > expected;
		case 'gte':
			return actual >= expected;
		case 'lt':
			return actual < expected;
		case 'lte':
			return actual <= expected;
		default:
			return actual === expected;
	}
}

export function matchesFilter<T>(row: T, filter: Filter, columns: Column<T>[]): boolean {
	if (filter.columnId === null) {
		const text = columns
			.filter((c) => c.searchable !== false)
			.map((c) => columnText(c, row))
			.join(' ');
		return containsAllWords(text, filter.value);
	}

	const column = columns.find((c) => c.id === filter.columnId);
	if (!column) return true;

	const actual = column.value(row);
	if (typeof actual === 'number' && filter.operator !== 'contains') {
		return matchesNumber(actual, filter.operator, filter.value);
	}
	if (filter.operator === 'equals') {
		const wanted = normalize(filter.value);
		return cellValues(column, row).some((value) => normalize(value) === wanted);
	}
	return containsAllWords(columnText(column, row), filter.value);
}

/** The values of a cell: several for a column with `values`, otherwise its one value. */
export function cellValues<T>(column: Column<T>, row: T): readonly string[] {
	return column.values?.(row) ?? [String(column.value(row))];
}

/**
 * Keeps the rows that match every filter. Exact values of the same column are alternatives,
 * because a row usually has only one of them: `Host: PAN` and `Host: Webis` keep the rows of
 * either host.
 */
export function applyFilters<T>(rows: T[], filters: Filter[], columns: Column<T>[]): T[] {
	if (filters.length === 0) return rows;
	const groups = Map.groupBy(filters, ({ id, columnId, operator }) =>
		columnId !== null && operator === 'equals' ? `${columnId}:equals` : id
	);
	const alternatives = [...groups.values()];
	return rows.filter((row) =>
		alternatives.every((group) => group.some((filter) => matchesFilter(row, filter, columns)))
	);
}

export function sortRows<T>(rows: T[], columns: Column<T>[], sort: SortState): T[] {
	if (!sort) return rows;
	const column = columns.find((c) => c.id === sort.columnId);
	if (!column) return rows;

	const factor = sort.direction === 'asc' ? 1 : -1;
	const sortValue = column.sortValue ?? column.value;
	return rows.toSorted((a, b) => {
		const left = sortValue(a);
		const right = sortValue(b);
		if (typeof left === 'number' && typeof right === 'number') return (left - right) * factor;
		return collator.compare(String(left), String(right)) * factor;
	});
}

/** The distinct values of a column in sorted order, e.g. for the suggestions of an enum column. */
export function distinctValues<T>(rows: T[], column: Column<T>, limit = 50): string[] {
	const values = new Set<string>();
	for (const row of rows) for (const value of cellValues(column, row)) values.add(value);
	return [...values].sort(collator.compare).slice(0, limit);
}

/** Text parts of a filter for display, e.g. `Submissions` + `≥ 10`. */
export function describeFilter<T>(
	filter: Filter,
	columns: Column<T>[]
): { column: string | null; text: string } {
	const column = filter.columnId ? columns.find((c) => c.id === filter.columnId) : undefined;
	const label = filter.columnId ? (column?.label ?? filter.columnId) : null;

	if (filter.operator === 'range') return { column: label, text: filter.value.replace('..', '-') };
	if (filter.operator === 'contains') return { column: label, text: filter.value };
	// An exact match on a text or enum column reads best without an operator: `Host: PAN`.
	if (filter.operator === 'equals' && column?.type !== 'number') {
		return { column: label, text: filter.value };
	}
	return { column: label, text: `${OPERATOR_SYMBOLS[filter.operator]} ${filter.value}` };
}
