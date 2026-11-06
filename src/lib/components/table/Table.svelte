<script lang="ts" generics="T">
	import type { ResolvedPathname } from '$app/types';
	import type { Snippet } from 'svelte';
	import Button from '../button/Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { arrowDownward } from '../icons/icons';
	import Link from '../link/Link.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { varyingWidth } from '../skeleton/skeleton.ts';
	import { applyFilters, distinctValues, sortRows } from './filtering';
	import TableSearch from './TableSearch.svelte';
	import type { Column, Filter, SortState } from './types';

	type CellContext = {
		row: T;
		column: Column<T>;
		value: string | number;
		/** The formatted value. */
		text: string;
		/** The link of the cell, if the column has `href` and it returned one. */
		href: ResolvedPathname | undefined;
	};

	type PlaceholderContext = {
		column: Column<T>;
		/** Index of the placeholder row, to vary widths. */
		index: number;
	};

	type Action = {
		label: string;
		/** SVG path of a 24x24 icon, e.g. `add` from `icons.ts`. */
		icon?: string;
		onclick?: () => void;
		/** Makes the button a link to an internal path. Build it with `resolve()`. */
		href?: ResolvedPathname;
	};

	let {
		columns,
		rows,
		rowKey,
		label,
		searchPlaceholder,
		sort = $bindable(null),
		filters = $bindable([]),
		cell,
		action,
		loading = false,
		placeholderRows = 20,
		placeholderCell
	}: {
		columns: Column<T>[];
		rows: T[];
		/** A unique, stable key per row. */
		rowKey: (row: T) => string | number;
		/** Names the table for assistive technology, e.g. "Tasks". */
		label: string;
		searchPlaceholder?: string;
		sort?: SortState;
		filters?: Filter[];
		/**
		 * Custom cell content. Without it, the plain value is shown, as a link if the column has `href`.
		 * With it, link the content yourself using `href` from the context.
		 */
		cell?: Snippet<[CellContext]>;
		/** A button right of the search bar, e.g. "New task". Give it `onclick` or `href`. */
		action?: Action;
		/**
		 * The rows are still loading: shows placeholder rows in the real columns. Search, filters and
		 * sorting stay usable and apply as soon as the rows arrive.
		 */
		loading?: boolean;
		/** Number of placeholder rows while loading. */
		placeholderRows?: number;
		/** Custom placeholder for a cell, to mirror a custom `cell` snippet. */
		placeholderCell?: Snippet<[PlaceholderContext]>;
	} = $props();

	const filtered = $derived(applyFilters(rows, filters, columns));
	const sorted = $derived(sortRows(filtered, columns, sort));
	const options = $derived(
		Object.fromEntries(
			columns.filter((c) => c.type === 'enum').map((c) => [c.id, distinctValues(rows, c)])
		)
	);

	const summary = $derived(
		filtered.length === rows.length
			? `${rows.length.toLocaleString('en')} rows`
			: `${filtered.length.toLocaleString('en')} of ${rows.length.toLocaleString('en')} rows`
	);

	const isSortable = (column: Column<T>) => column.sortable !== false;
	const alignEnd = (column: Column<T>) =>
		(column.align ?? (column.type === 'number' ? 'end' : 'start')) === 'end';

	function ariaSort(column: Column<T>) {
		if (sort?.columnId !== column.id) return undefined;
		return sort.direction === 'asc' ? 'ascending' : 'descending';
	}

	/** none → first direction → opposite direction → none. Numbers start with the largest. */
	function toggleSort(column: Column<T>) {
		const first = column.type === 'number' ? 'desc' : 'asc';
		if (sort?.columnId !== column.id) sort = { columnId: column.id, direction: first };
		else if (sort.direction === first)
			sort = { columnId: column.id, direction: first === 'asc' ? 'desc' : 'asc' };
		else sort = null;
	}

	function format(value: string | number) {
		return typeof value === 'number' ? value.toLocaleString('en').replaceAll(',', ' ') : value;
	}

	function clearFilters() {
		filters = [];
	}

	/** Numbers are short; text varies from a short word to most of the column. */
	function placeholderWidth(column: Column<T>, row: number, columnIndex: number) {
		const seed = row * columns.length + columnIndex;
		return column.type === 'number' ? varyingWidth(seed, 2, 4, 'ch') : varyingWidth(seed, 35, 85);
	}
</script>

<section class="table">
	<div class="toolbar">
		<TableSearch
			{columns}
			bind:filters
			{options}
			label="Filter {label}"
			placeholder={searchPlaceholder}
		/>
		<p class="summary" role="status">
			{#if loading}
				<span class="sr-only">Loading {label.toLowerCase()}…</span>
				<Skeleton width="4.5rem" />
			{:else}
				{summary}
			{/if}
		</p>
		{#if action}
			<Button {...action} />
		{/if}
	</div>

	<div class="scroller">
		<table aria-busy={loading}>
			<caption class="sr-only">{label}</caption>
			<colgroup>
				{#each columns as column (column.id)}
					<col style:width={column.width} />
				{/each}
			</colgroup>
			<thead>
				<tr>
					{#each columns as column (column.id)}
						<th scope="col" class:end={alignEnd(column)} aria-sort={ariaSort(column)}>
							{#if isSortable(column)}
								<button type="button" class="sort" onclick={() => toggleSort(column)}>
									{column.label}
									<span
										class="arrow"
										class:sorted={sort?.columnId === column.id}
										class:ascending={sort?.columnId === column.id && sort.direction === 'asc'}
									>
										<Icon path={arrowDownward} size={14} />
									</span>
								</button>
							{:else}
								{column.label}
							{/if}
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#if loading}
					{#each { length: placeholderRows }, index (index)}
						<tr class="placeholder" aria-hidden="true">
							{#each columns as column, columnIndex (column.id)}
								<td class:end={alignEnd(column)}>
									{#if placeholderCell}
										{@render placeholderCell({ column, index })}
									{:else}
										<Skeleton width={placeholderWidth(column, index, columnIndex)} />
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
				{:else}
					{@render body()}
				{/if}
			</tbody>
		</table>
	</div>
</section>

{#snippet body()}
	{#each sorted as row (rowKey(row))}
		<tr>
			{#each columns as column (column.id)}
				{@const value = column.value(row)}
				{@const text = format(value)}
				{@const href = column.href?.(row)}
				<td class:end={alignEnd(column)} class:number={column.type === 'number'}>
					{#if cell}
						{@render cell({ row, column, value, text, href })}
					{:else if href}
						<Link {href}>{text}</Link>
					{:else}
						{text}
					{/if}
				</td>
			{/each}
		</tr>
	{:else}
		<tr class="empty">
			<td colspan={columns.length}>
				No rows match.
				{#if filters.length > 0}
					<button type="button" class="link" onclick={clearFilters}>Clear all filters</button>
				{/if}
			</td>
		</tr>
	{/each}
{/snippet}

<style>
	.table {
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		font-size: 0.8125rem; /* 13px */
		line-height: 1.25rem;
		/* Wider than this the columns would stretch and the eye has to travel across the screen. */
		max-width: 80rem;
		overflow: clip;
	}

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		padding: 0.5rem;
	}

	.summary {
		margin: 0;
		color: var(--color-text-muted);
		white-space: nowrap;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	th,
	td {
		padding: 0.125rem 0.5rem;
		text-align: start;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	th.end,
	td.end {
		text-align: end;
	}

	td.number {
		font-variant-numeric: tabular-nums;
	}

	thead th {
		position: sticky;
		top: 0;
		z-index: 1;
		height: 2rem;
		border-block: 1px solid var(--color-outline-variant);
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
	}

	tbody tr {
		height: 1.75rem;
		border-bottom: 1px solid var(--color-surface-mid);
	}

	tbody tr:not(.placeholder):hover {
		background: rgb(31 79 163 / 0.05);
	}

	.sort {
		display: inline-flex;
		align-items: center;
		gap: 0.125rem;
		margin: -0.125rem -0.375rem;
		padding: 0.125rem 0.375rem;
		border: 0;
		border-radius: 0.375rem;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	/* The arrow sits left of the label, so a right-aligned label lines up with its values. */
	th.end .sort {
		flex-direction: row-reverse;
	}

	.sort:hover {
		background: rgb(31 79 163 / 0.1);
	}

	.arrow {
		display: inline-flex;
		opacity: 0;
		transition: transform 0.15s;
	}

	.sort:hover .arrow,
	.sort:focus-visible .arrow {
		opacity: 0.5;
	}

	.arrow.sorted {
		opacity: 1;
		color: var(--color-primary);
	}

	.arrow.ascending {
		transform: rotate(180deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.arrow {
			transition: none;
		}
	}

	.empty {
		height: 4rem;
		text-align: center;
		color: var(--color-text-muted);
	}

	.empty td {
		text-align: center;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.link:hover {
		text-decoration: underline;
	}

	@media (width < 760px) {
		.scroller {
			overflow-x: auto;
		}

		table {
			min-width: 36rem;
		}
	}
</style>
