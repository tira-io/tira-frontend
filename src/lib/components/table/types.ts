import type { ResolvedPathname } from '$app/types';

export type ColumnType = 'text' | 'number' | 'enum';

export type Column<T> = {
	/** Stable identifier, used in filters (`id:value`) and for sorting. */
	id: string;
	label: string;
	/** Raw value of the column, used for sorting and filtering. */
	value: (row: T) => string | number;
	/**
	 * The text shown in the cell and the card, if it differs from the value, e.g. a date written
	 * out while the value is the sortable ISO date. Search and filters still use the value.
	 */
	text?: (row: T) => string;
	/** `number` enables comparisons (`>10`, `10..50`), `enum` suggests the distinct values. */
	type?: ColumnType;
	/** Text that is searched, if it differs from the value (e.g. name plus description). */
	searchText?: (row: T) => string;
	align?: 'start' | 'end';
	/** Links the cell to an internal page. Build the path with `resolve()` from `$app/paths`. */
	href?: (row: T) => ResolvedPathname | undefined;
	sortable?: boolean;
	searchable?: boolean;
	/**
	 * The column's place in the card of a row, which phones show instead of the table. By default
	 * the first column is the title, `enum` columns are badges, `number` columns are counts
	 * ("12 submissions") and other columns are lines below the title. See `cards.ts`.
	 */
	card?: CardRole;
	/**
	 * A line of secondary text below the title in the card, e.g. a description. Only used by the
	 * title column. `previous` is the row shown above, e.g. to leave out repeated text.
	 */
	description?: (row: T, previous: T | undefined) => string | undefined;
	/**
	 * The beginning of the cell's text to show in grey, e.g. the name a row repeats from the row
	 * shown above (`previous`), so that only the rest stands out. Works for links too.
	 */
	muted?: (row: T, previous: T | undefined) => string | undefined;
};

/** `hidden` leaves the column out of the card. */
export type CardRole = 'title' | 'line' | 'badge' | 'count' | 'hidden';

export type Operator = 'contains' | 'equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'range';

export type Filter = {
	/** Identifies the filter, so the same filter can't be added twice. */
	id: string;
	/** `null` searches all searchable columns. */
	columnId: string | null;
	operator: Operator;
	value: string;
};

export type SortDirection = 'asc' | 'desc';

export type SortState = { columnId: string; direction: SortDirection } | null;
