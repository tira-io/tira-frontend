import type { ResolvedPathname } from '$app/types';

export type ColumnType = 'text' | 'number' | 'enum';

export type Column<T> = {
	/** Stable identifier, used in filters (`id:value`) and for sorting. */
	id: string;
	label: string;
	/** Raw value of the column, used for sorting and filtering. */
	value: (row: T) => string | number;
	/** `number` enables comparisons (`>10`, `10..50`), `enum` suggests the distinct values. */
	type?: ColumnType;
	/** Text that is searched, if it differs from the value (e.g. name plus description). */
	searchText?: (row: T) => string;
	align?: 'start' | 'end';
	/** CSS width. A column without width takes the remaining space. */
	width?: string;
	/** Links the cell to an internal page. Build the path with `resolve()` from `$app/paths`. */
	href?: (row: T) => ResolvedPathname | undefined;
	sortable?: boolean;
	searchable?: boolean;
};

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
