<script lang="ts" generics="T">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { ResolvedPathname } from '$app/types';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { MediaQuery, SvelteSet } from 'svelte/reactivity';
	import { formatCount } from '#lib/format.ts';
	import Abbreviated from '../abbreviated/Abbreviated.svelte';
	import Button from '../button/Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { arrowDownward, chevronRight } from '../icons/icons.ts';
	import Link from '../link/Link.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import {
		rememberLayout,
		rememberedLayout,
		varyingWidth,
		type TableLayout
	} from '../skeleton/skeleton.ts';
	import { cardLayout, countParts } from './cards.ts';
	import CellBadge from './CellBadge.svelte';
	import {
		applyFilters,
		cellValues,
		distinctValues,
		parseFilter,
		serializeFilter,
		sortRows
	} from './filtering.ts';
	import MutedText from './MutedText.svelte';
	import TableFooter from './TableFooter.svelte';
	import TableSearch from './TableSearch.svelte';
	import type { Column, Filter, SortState } from './types.ts';

	type CellContext = {
		row: T;
		column: Column<T>;
		value: string | number;
		/** The formatted value. */
		text: string;
		/** The link of the cell, if the column has `href` and it returned one. */
		href: ResolvedPathname | undefined;
		/** The row shown directly above, after sorting and filtering; `undefined` for the first row. */
		previous: T | undefined;
		/** The beginning of `text` to show in grey (`Column.muted`). Render it with `Abbreviated`
		 * (or `MutedText` where text wraps). */
		muted: string | undefined;
	};

	type PlaceholderContext = {
		column: Column<T>;
		/** Index of the placeholder row, to vary widths. */
		index: number;
	};

	type Selection = {
		/** Keys (`rowKey`) of the selected rows. The table adds and removes them. */
		selected: SvelteSet<string | number>;
		/** Names a row for its checkbox, e.g. "Select samrad17". */
		label: (row: T) => string;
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
		urlParam = 'filter',
		cell,
		action,
		loading = false,
		placeholderRows = 20,
		placeholderCell,
		details,
		rowActions,
		compactSearchPlaceholder,
		selection,
		highlight,
		toolbarStart,
		toolbarEnd,
		emptyText = 'No rows yet.',
		searchable = true,
		wrap = false,
		pageSize,
		limit,
		more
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
		 * Keeps the filters in this query parameter of the URL (`?filter=host:equals:PAN`, once per
		 * filter): a new filter adds a history entry, so Back undoes it, and a link with filters
		 * opens the table filtered. `null` for a table that must not touch the URL, or when a page has
		 * several tables (give each its own parameter).
		 */
		urlParam?: string | null;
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
		/**
		 * Makes rows expandable: a button at the end of each row shows this content below the row
		 * (inside the card on phones). Several rows can be open at once.
		 */
		details?: Snippet<[{ row: T }]>;
		/**
		 * Buttons that act on a row, e.g. Edit and Delete: in a last column of the table, and at the
		 * bottom of the card on phones. Keep them few and give each a label naming the row.
		 */
		rowActions?: Snippet<[{ row: T }]>;
		/** A shorter search placeholder for narrow screens. */
		compactSearchPlaceholder?: string;
		/** Adds a checkbox to every row, and one to the header that selects all visible rows. */
		selection?: Selection;
		/** Rows to emphasize, e.g. the runs of the signed-in user. */
		highlight?: (row: T) => boolean;
		/** Controls before the search, e.g. a selector of what the table shows. */
		toolbarStart?: Snippet;
		/** Controls after the row count, e.g. a column picker. */
		toolbarEnd?: Snippet;
		/** Shown when there are no rows at all (rather than none that match the filters). */
		emptyText?: string;
		/** `false` leaves out the toolbar with the search, for a short list. */
		searchable?: boolean;
		/** Long text wraps instead of being shortened in one line, e.g. the titles of papers. */
		wrap?: boolean;
		/** Splits long lists into pages of this many rows, with buttons below the table. */
		pageSize?: number;
		/** Shows this many rows at first. The footer leads to the rest: with `more`, or in place. */
		limit?: number;
		/** Where all rows are, if not in this table. Only with `limit`. */
		more?: { label: string; href: ResolvedPathname };
	} = $props();

	// Matches the breakpoint of the styles; on the server (no screen) it is false.
	// Phones show every row as a card built from the columns (see `cards.ts`), tables only from 760px.
	const narrow = new MediaQuery('width < 760px', false);
	// Only the layout in use is rendered: a list of 800 rows in both layouts doubles the DOM and slows
	// down the page. The first render is always the table, so prerendered HTML and hydration agree;
	// once mounted, phones switch to the cards (before the first paint when rendered in the browser).
	let mounted = $state(false);
	onMount(() => (mounted = true));
	const showCards = $derived(mounted && narrow.current);

	// A table wider than its container (many columns, a narrow window) scrolls sideways. Only then:
	// a scrolling container would also stop the header from sticking to the top of the page.
	let overflowing = $state(false);

	function watchOverflow(scroller: HTMLElement) {
		const table = scroller.querySelector('table');
		if (!table) return;
		const observer = new ResizeObserver(() => {
			overflowing = table.offsetWidth > scroller.clientWidth + 1;
		});
		observer.observe(scroller);
		observer.observe(table);
		return () => observer.disconnect();
	}

	const visibleColumns = $derived(columns.filter((column) => !column.hidden));
	const layout = $derived(cardLayout(columns));
	const columnCount = $derived(
		visibleColumns.length + (details ? 1 : 0) + (selection ? 1 : 0) + (rowActions ? 1 : 0)
	);

	// The placeholders of the next visit take the widths the table had last time, so the columns do
	// not jump when the rows arrive.
	const layoutKey = $derived(`${page.route?.id ?? ''}|${label}`);
	let remembered = $state.raw<TableLayout>();
	onMount(() => (remembered = rememberedLayout(layoutKey)));

	const placeholderLayout = $derived(
		loading && remembered?.columns.length === columnCount ? remembered : undefined
	);

	/** Remembers the widths of the loaded, unfiltered table, again whenever what it reads changes. */
	function rememberColumnWidths(table: HTMLTableElement) {
		if (loading || rows.length === 0 || filters.length > 0) return;
		const headers = [...(table.tHead?.rows[0]?.cells ?? [])];
		const tableWidth = table.getBoundingClientRect().width;
		const frame = table.closest('section');
		if (!frame || tableWidth === 0) return;
		rememberLayout(layoutKey, {
			width: Math.round(frame.getBoundingClientRect().width),
			columns: headers.map((cell) => cell.getBoundingClientRect().width / tableWidth)
		});
	}

	const id = $props.id();
	const expanded = new SvelteSet<string | number>();
	const detailsId = (key: string | number, place: 'row' | 'card') => `${id}-${place}-${key}`;
	const rowTitle = (row: T) => String(layout.title?.value(row) ?? rowKey(row));

	function toggle(key: string | number) {
		if (expanded.has(key)) expanded.delete(key);
		else expanded.add(key);
	}

	// What is being typed in the search applies, too, shortly after the last keystroke.
	let draftFilter: Filter | null = $state(null);
	const activeFilters = $derived(draftFilter ? [...filters, draftFilter] : filters);
	const filtered = $derived(applyFilters(rows, activeFilters, columns));
	const sorted = $derived(sortRows(filtered, columns, sort));

	/** "Show all" lifts the `limit`. */
	let isShowingAll = $state(false);
	// Starts over at the first page whenever the filters or the order change.
	let pageIndex = $derived.by(() => {
		void activeFilters;
		void sort;
		return 0;
	});
	const pageCount = $derived(pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1);
	// At most the last page, which comes earlier when rows go away.
	const currentPage = $derived(Math.min(pageIndex, pageCount - 1));
	const pageStart = $derived(pageSize ? currentPage * pageSize : 0);
	const shown = $derived.by(() => {
		if (pageSize) return sorted.slice(pageStart, pageStart + pageSize);
		return limit && !isShowingAll ? sorted.slice(0, limit) : sorted;
	});

	let section: HTMLElement | undefined;

	/** Turns the page. The next rows start at the top, so the table scrolls there if it is out of view. */
	function turnPage(step: 1 | -1) {
		pageIndex = currentPage + step;
		if (section && section.getBoundingClientRect().top < 0) section.scrollIntoView();
	}

	// "Select all" acts on the visible rows, i.e. after filtering.
	const visibleKeys = $derived(sorted.map(rowKey));
	const selectedVisible = $derived(
		selection ? visibleKeys.filter((key) => selection.selected.has(key)).length : 0
	);
	const allSelected = $derived(visibleKeys.length > 0 && selectedVisible === visibleKeys.length);

	function toggleSelected(key: string | number) {
		if (!selection) return;
		if (selection.selected.has(key)) selection.selected.delete(key);
		else selection.selected.add(key);
	}

	function toggleAll() {
		if (!selection) return;
		const select = !allSelected;
		for (const key of visibleKeys) {
			if (select) selection.selected.add(key);
			else selection.selected.delete(key);
		}
	}

	// The filters live in the URL as well. Both effects only ever copy the newer side to the older
	// one, and do nothing when the two agree, so they cannot trigger each other in a loop.
	const filterParam = $derived(searchable ? urlParam : null);
	const sameTexts = (left: string[], right: string[]) =>
		JSON.stringify(left) === JSON.stringify(right);
	// The URL as the page reported it last, and as the table last knew or asked for it. They differ
	// because `page.url` does not follow the shallow history entries the table pushes.
	let pageSeen: string | undefined;
	let urlSeen: string | undefined;
	let urlWritten = false;

	/** Makes the filters what the URL says, if the table does not already show that. */
	function readUrl(fromUrl: string[], first = false) {
		const seen = JSON.stringify(fromUrl);
		if (seen === urlSeen) return;
		urlSeen = seen;
		// Filters the table starts with stay, if the URL says nothing.
		if (first && fromUrl.length === 0) return;
		const parsed = fromUrl
			.map((text) => parseFilter(text, columns))
			.filter((filter): filter is Filter => filter !== null);
		if (!sameTexts(parsed.map(serializeFilter), filters.map(serializeFilter))) filters = parsed;
	}

	// While loading, the columns may be placeholders (e.g. the measures of a leaderboard): filters on
	// them would be dropped as unknown. Both directions wait for the real columns.
	$effect(() => {
		if (!filterParam || loading) return;
		// On load and when a link or navigation changes the URL. Only a change of the URL counts, not
		// of anything else this effect reads (e.g. new columns).
		const fromUrl = page.url.searchParams.getAll(filterParam);
		const seen = JSON.stringify(fromUrl);
		if (seen === pageSeen) return;
		const first = pageSeen === undefined;
		pageSeen = seen;
		untrack(() => readUrl(fromUrl, first));
	});

	// Back and Forward between the entries of the table.
	function onpopstate() {
		if (filterParam) readUrl(new URL(location.href).searchParams.getAll(filterParam));
	}
	$effect(() => {
		if (!filterParam || loading) return;
		// Filters -> URL: a history entry per change, without scrolling or reloading data.
		const texts = filters.map(serializeFilter);
		const url = new URL(untrack(() => page.url.href));
		const first = !urlWritten;
		urlWritten = true;
		// `urlSeen` is the URL as the table last knew it (`page.url` is slow to follow a shallow push).
		if (JSON.stringify(texts) === urlSeen) return;
		url.searchParams.delete(filterParam);
		for (const text of texts) url.searchParams.append(filterParam, text);
		// The URL the table asks for counts as seen: Back is what changes it again.
		urlSeen = JSON.stringify(texts);
		// The path is the current one, which is resolved already. The filters the table starts with
		// replace the entry instead of adding one, so Back leaves the page.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		void goto(url, {
			replace: first,
			state: untrack(() => page.state),
			shallow: true
		});
	});

	const options = $derived(
		Object.fromEntries(
			columns.filter((c) => c.type === 'enum').map((c) => [c.id, distinctValues(rows, c)])
		)
	);

	const summary = $derived(
		filtered.length === rows.length
			? `${formatCount(rows.length)} rows`
			: `${formatCount(filtered.length)} of ${formatCount(rows.length)} rows`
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
		return typeof value === 'number' ? formatCount(value) : value;
	}

	/** The text a cell or card shows for a column: its `text`, or else its formatted value. */
	function textOf(column: Column<T>, row: T): string {
		return column.text?.(row) ?? format(column.value(row));
	}

	/** The width the column asks for. The checkbox of a selection comes before the first column. */
	function columnWidth(index: number): string | undefined {
		if (placeholderLayout) return `${placeholderLayout.columns[index] * 100}%`;
		return visibleColumns[selection ? index - 1 : index]?.width;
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

<svelte:window {onpopstate} />

<section
	bind:this={section}
	class={['table', { 'cards-mode': showCards, bare: !searchable, wrap }]}
	style:width={placeholderLayout && !showCards
		? `min(${placeholderLayout.width}px, 100%)`
		: undefined}
>
	{#if searchable}
		<div class="toolbar">
			{#if toolbarStart}{@render toolbarStart()}{/if}
			<TableSearch
				{columns}
				bind:filters
				bind:draftFilter
				{options}
				label="Filter {label}"
				placeholder={narrow.current && compactSearchPlaceholder
					? compactSearchPlaceholder
					: searchPlaceholder}
			/>
			<p class="summary" role="status">
				{#if loading}
					<span class="sr-only">Loading {label.toLowerCase()}…</span>
					<Skeleton width="4.5rem" />
				{:else}
					{summary}
				{/if}
			</p>
			{#if toolbarEnd}{@render toolbarEnd()}{/if}
			{#if action}
				<div class="action">
					<Button {...action} />
				</div>
			{/if}
		</div>
	{/if}

	{#if !showCards}
		<div class={['scroller', { overflowing }]} {@attach watchOverflow}>
			<table aria-busy={loading} {@attach rememberColumnWidths}>
				<caption class="sr-only">{label}</caption>
				<colgroup>
					{#each { length: columnCount }, index (index)}
						<col
							class={{
								'select-column': selection && index === 0,
								'toggle-column': details && index === columnCount - 1
							}}
							style:width={columnWidth(index)}
						/>
					{/each}
				</colgroup>
				<thead>
					<tr>
						{#if selection}
							<th scope="col" class="select-cell">
								<input
									type="checkbox"
									aria-label="Select all visible {label.toLowerCase()}"
									checked={allSelected}
									indeterminate={selectedVisible > 0 && !allSelected}
									disabled={loading || visibleKeys.length === 0}
									onchange={toggleAll}
								/>
							</th>
						{/if}
						{#each visibleColumns as column (column.id)}
							<th scope="col" class={{ end: alignEnd(column) }} aria-sort={ariaSort(column)}>
								{#if isSortable(column)}
									<button type="button" class="sort" onclick={() => toggleSort(column)}>
										{column.label}
										<span
											class={[
												'arrow',
												{
													sorted: sort?.columnId === column.id,
													ascending: sort?.columnId === column.id && sort.direction === 'asc'
												}
											]}
										>
											<Icon path={arrowDownward} size={14} />
										</span>
									</button>
								{:else}
									{column.label}
								{/if}
							</th>
						{/each}
						{#if rowActions}
							<th scope="col" class="end"><span class="sr-only">Actions</span></th>
						{/if}
						{#if details}
							<th scope="col" class="toggle-header"><span class="sr-only">Details</span></th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#if loading}
						{#each { length: placeholderRows }, index (index)}
							<tr class="placeholder" aria-hidden="true">
								{#if selection}<td></td>{/if}
								{#each visibleColumns as column, columnIndex (column.id)}
									<td class={{ end: alignEnd(column) }}>
										{#if placeholderCell}
											{@render placeholderCell({ column, index })}
										{:else}
											<Skeleton width={placeholderWidth(column, index, columnIndex)} />
										{/if}
									</td>
								{/each}
								{#if rowActions}<td></td>{/if}
								{#if details}<td></td>{/if}
							</tr>
						{/each}
					{:else}
						{@render tableRows()}
					{/if}
				</tbody>
			</table>
		</div>
	{:else}
		<ul class="cards" aria-label={label} aria-busy={loading}>
			{#if loading}
				{#each { length: placeholderRows }, index (index)}
					{@render placeholderCard(index)}
				{/each}
			{:else}
				{#each shown as row, index (rowKey(row))}
					{@render card(row, index > 0 ? shown[index - 1] : undefined)}
				{:else}
					<li class="empty">{@render noRows()}</li>
				{/each}
			{/if}
		</ul>
	{/if}

	{#if pageSize && sorted.length > pageSize}
		<TableFooter
			text="{formatCount(pageStart + 1)}–{formatCount(pageStart + shown.length)} of {formatCount(
				sorted.length
			)}"
		>
			<Button
				label="Previous"
				variant="outlined"
				disabled={currentPage === 0}
				onclick={() => turnPage(-1)}
			/>
			<Button
				label="Next"
				variant="outlined"
				disabled={currentPage === pageCount - 1}
				onclick={() => turnPage(1)}
			/>
		</TableFooter>
	{:else if shown.length < sorted.length}
		<TableFooter
			text="Showing {formatCount(shown.length)} of {formatCount(
				sorted.length
			)} {label.toLowerCase()}"
		>
			{#if more}
				<Link href={more.href}>{more.label}</Link>
			{:else}
				<button type="button" class="link" onclick={() => (isShowingAll = true)}>Show all</button>
			{/if}
		</TableFooter>
	{/if}
</section>

{#snippet cellContent(row: T, column: Column<T>, previous: T | undefined)}
	{@const text = textOf(column, row)}
	{@const href = column.href?.(row)}
	{@const muted = column.muted?.(row, previous)}
	{#if cell}
		{@render cell({ row, column, value: column.value(row), text, href, previous, muted })}
	{:else if href}
		<Link {href}><Abbreviated {text} {muted} /></Link>
	{:else}
		<Abbreviated {text} {muted} />
	{/if}
{/snippet}

{#snippet noRows()}
	{rows.length === 0 ? emptyText : 'No rows match.'}
	{#if filters.length > 0}
		<button type="button" class="link" onclick={clearFilters}>Clear all filters</button>
	{/if}
{/snippet}

{#snippet toggleButton(row: T, place: 'row' | 'card')}
	{@const key = rowKey(row)}
	{@const open = expanded.has(key)}
	<button
		type="button"
		class={['toggle', { open }]}
		aria-expanded={open}
		aria-controls={open ? detailsId(key, place) : undefined}
		aria-label="Details of {rowTitle(row)}"
		onclick={() => toggle(key)}
	>
	</button>
{/snippet}

{#snippet checkbox(row: T)}
	{@const key = rowKey(row)}
	<input
		type="checkbox"
		aria-label="Select {selection?.label(row)}"
		checked={selection?.selected.has(key)}
		onchange={() => toggleSelected(key)}
	/>
{/snippet}

{#snippet tableRows()}
	{#each shown as row, index (rowKey(row))}
		{@const previous = index > 0 ? shown[index - 1] : undefined}
		{@const key = rowKey(row)}
		<tr class={{ expanded: details && expanded.has(key), highlight: highlight?.(row) }}>
			{#if selection}
				<td class="select-cell">{@render checkbox(row)}</td>
			{/if}
			{#each visibleColumns as column (column.id)}
				<td class={{ end: alignEnd(column), number: column.type === 'number' }}>
					{@render cellContent(row, column, previous)}
				</td>
			{/each}
			{#if rowActions}
				<td class="end actions-cell">
					<span class="row-actions">{@render rowActions({ row })}</span>
				</td>
			{/if}
			{#if details}
				<td class="toggle-cell">{@render toggleButton(row, 'row')}</td>
			{/if}
		</tr>
		{#if details && expanded.has(key)}
			<tr class="details-row" id={detailsId(key, 'row')}>
				<td colspan={columnCount}>{@render details({ row })}</td>
			</tr>
		{/if}
	{:else}
		<tr class="empty">
			<td colspan={columnCount}>{@render noRows()}</td>
		</tr>
	{/each}
{/snippet}

<!-- A row as a card, for phones. -->
{#snippet card(row: T, previous: T | undefined)}
	{@const key = rowKey(row)}
	{@const href = layout.title?.href?.(row)}
	<!-- With `cardCell`, the snippet decides what else the title shows. -->
	{@const description = layout.title?.cardCell
		? undefined
		: layout.title?.description?.(row, previous)}
	<li
		class={[
			'card',
			{ linked: href, expandable: details, selectable: selection, highlight: highlight?.(row) }
		]}
	>
		{#if selection}<span class="card-select">{@render checkbox(row)}</span>{/if}
		{#if layout.title}
			{@const title = textOf(layout.title, row)}
			{@const muted = layout.title.muted?.(row, previous)}
			<span class="card-title">
				{#if layout.title.cardCell}
					{@render cellContent(row, layout.title, previous)}
				{:else if href}
					<Link {href}><MutedText text={title} {muted} /></Link>
				{:else}
					<MutedText text={title} {muted} />
				{/if}
			</span>
		{/if}
		{#if description}<span class="card-description">{description}</span>{/if}
		{#each layout.lines as column (column.id)}
			{@const lineHref = column.href?.(row)}
			{@const text = textOf(column, row)}
			<span class="card-line">
				<span class="card-line-label">{column.label}</span>
				{#if column.cardCell}
					{@render cellContent(row, column, previous)}
				{:else if lineHref}
					<Link href={lineHref}>{text}</Link>
				{:else}
					{text}
				{/if}
			</span>
		{/each}
		{#if layout.meta.length > 0}
			<span class="card-meta">
				{#each layout.meta as column (column.id)}
					{@const value = column.value(row)}
					{#if layout.counts.has(column) && typeof value === 'number'}
						{@const { number, noun } = countParts(column.label, value)}
						<span class={['count', { zero: value === 0 }]}><strong>{number}</strong> {noun}</span>
					{:else if column.values}
						{#each cellValues(column, row) as text (text)}<CellBadge {text} />{/each}
					{:else}
						<CellBadge text={textOf(column, row)} />
					{/if}
				{/each}
			</span>
		{/if}
		{#if rowActions}
			<span class="card-actions">{@render rowActions({ row })}</span>
		{/if}
		{#if details}
			<span class="card-toggle">{@render toggleButton(row, 'card')}</span>
		{:else if href}
			<span class="chevron" aria-hidden="true"><Icon path={chevronRight} size={24} /></span>
		{/if}
		{#if details && expanded.has(key)}
			<div class="card-details" id={detailsId(key, 'card')}>{@render details({ row })}</div>
		{/if}
	</li>
{/snippet}

<!-- The loading state of a card: the same lines as `card`. -->
{#snippet placeholderCard(index: number)}
	<li class={['card placeholder', { selectable: selection }]} aria-hidden="true">
		{#if layout.title}
			<span class="card-title"><Skeleton width={varyingWidth(index, 45, 85)} /></span>
			{#if layout.title.description}
				<span class="card-description"><Skeleton width={varyingWidth(index + 4, 75, 95)} /></span>
			{/if}
		{/if}
		{#each layout.lines as column, lineIndex (column.id)}
			<span class="card-line">
				<span class="card-line-label">{column.label}</span>
				<Skeleton width={varyingWidth(index + lineIndex, 35, 70)} />
			</span>
		{/each}
		{#if layout.meta.length > 0}
			<span class="card-meta">
				{#each layout.meta as column, metaIndex (column.id)}
					{#if layout.counts.has(column)}
						<Skeleton width={varyingWidth(index + metaIndex, 5, 7, 'rem')} />
					{:else}
						<Skeleton width={varyingWidth(index + metaIndex, 3, 6, 'rem')} height="1.25rem" />
					{/if}
				{/each}
			</span>
		{/if}
	</li>
{/snippet}

<style>
	.table {
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		font-size: 0.8125rem; /* 13px */
		line-height: 1.25rem;
		/*
		 * At least the readable content width, but it grows with the content (to the right) so no cell
		 * is cut off. Only when the page is full does the table scroll sideways inside the card, so
		 * the space left and right of the card stays equal.
		 */
		width: fit-content;
		min-width: min(100%, var(--content-max-width));
		max-width: 100%;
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
		border-collapse: separate;
		border-spacing: 0;
	}

	th,
	td {
		padding: 0.125rem 0.5rem;
		text-align: start;
		white-space: nowrap;
	}

	th.end,
	td.end {
		text-align: end;
	}

	td.number {
		font-variant-numeric: tabular-nums;
	}

	/* Long labels wrap (e.g. after the hyphen of "micro-precision") instead of being cut off. */
	thead th {
		white-space: normal;
		overflow-wrap: break-word;
		line-height: 1rem;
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
		--row-tint: transparent;
		height: 1.75rem;
		background: var(--row-tint);
	}

	tbody td {
		border-bottom: 1px solid var(--color-surface-mid);
	}

	tbody tr:not(.placeholder):hover {
		--row-tint: rgb(31 79 163 / 0.05);
	}

	/*
	 * A block, not inline: an inline button sits on the baseline of the header's line, and which
	 * baseline it uses depends on the order of its items. As a block it is centred in the header like
	 * the plain label of a column that cannot be sorted.
	 */
	.sort {
		display: flex;
		width: fit-content;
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
		margin-left: auto;
	}

	.sort:hover {
		background: var(--color-primary-tint);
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

	/* Rounds the bottom corners. Not the card itself: the suggestions of the search reach out of it. */
	.scroller {
		border-radius: 0 0 0.75rem 0.75rem;
		overflow: clip;
	}

	.scroller.overflowing {
		overflow-x: auto;
	}

	/* Without a toolbar, the header is the top of the card. */
	.bare .scroller {
		border-radius: 0.75rem;
	}

	.bare thead th {
		border-top: 0;
	}

	/* Text of several lines needs more room around it, and the rows line up at the first one. */
	.wrap :is(th, td) {
		padding-inline: 0.625rem;
	}

	.wrap tbody td {
		padding-block: 0.375rem;
		vertical-align: top;
		white-space: normal;
		overflow-wrap: break-word;
	}

	@media (width < 760px) {
		.scroller {
			overflow-x: auto;
		}

		table {
			min-width: 36rem;
		}
	}

	/* Row actions: compact buttons in one line at the end of the row. */
	.actions-cell {
		padding-block: 0.25rem;
		white-space: nowrap;
	}

	.row-actions {
		display: inline-flex;
		gap: 0.125rem;
	}

	/* Expandable rows. */
	.toggle-column {
		width: 3rem;
	}

	.toggle-cell {
		padding-block: 0;
		text-align: center;
	}

	/*
	 * The details buttons float at the right edge, so they stay reachable while a wide table scrolls
	 * sideways. The cell needs an opaque background: the row's tint (`--row-tint`) over the surface.
	 */
	.toggle-cell,
	.toggle-header {
		position: sticky;
		right: 0;
	}

	.toggle-cell {
		background-color: var(--color-surface-raised);
		background-image: linear-gradient(var(--row-tint), var(--row-tint));
	}

	.toggle-header {
		z-index: 2;
	}

	.overflowing .toggle-cell,
	.overflowing .toggle-header {
		box-shadow: inset 1px 0 0 var(--color-outline-variant);
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		border-radius: 0.375rem;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.toggle:hover {
		background: var(--color-primary-tint);
		color: var(--color-text);
	}

	/* A chevron pointing down; up when open. */
	.toggle::after {
		content: '';
		width: 0.5rem;
		height: 0.5rem;
		margin-top: -0.25rem;
		border-right: 2px solid currentColor;
		border-bottom: 2px solid currentColor;
		transform: rotate(45deg);
		transition: transform 0.15s;
	}

	.toggle.open::after {
		margin-top: 0.25rem;
		transform: rotate(225deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.toggle::after {
			transition: none;
		}
	}

	tbody tr.expanded,
	tbody tr.expanded:hover,
	.details-row {
		--row-tint: var(--color-surface-low);
	}

	.details-row td {
		padding: 0.75rem 1rem 1rem;
		white-space: normal;
		overflow: visible;
	}

	/* Cards: phones show every row as a card instead of the table. */
	.cards {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	@media (width < 760px) {
		.cards-mode {
			/* Full width: the cards reach the screen edges like a list. */
			width: auto;
			max-width: none;
			margin-inline: calc(-1 * var(--container-padding));
			border: 0;
			border-radius: 0;
			background: none;
			font-size: 0.875rem;
			line-height: 1.25rem;
			overflow: visible;
		}

		.cards-mode .toolbar {
			padding: 0 var(--container-padding) 0.75rem;
		}

		/* The row count stays available to screen readers. */
		.cards-mode .summary {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.cards {
			border-top: 1px solid var(--color-outline-variant);
			background: var(--color-surface-raised);
		}

		.card {
			position: relative;
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
			padding: 0.875rem var(--container-padding);
			border-bottom: 1px solid var(--color-outline-variant);
		}

		.card.linked,
		.card.expandable {
			padding-right: calc(var(--container-padding) + 2.5rem);
		}

		.card.linked:hover {
			background: var(--color-surface-low);
		}

		/* The title link covers the whole card, so the card is one big touch target. */
		.card-title :global(a)::after {
			content: '';
			position: absolute;
			inset: 0;
		}

		.card-title :global(a:focus-visible) {
			outline: none;
		}

		.card-title :global(a:focus-visible)::after {
			outline: 3px solid var(--focus-ring);
			outline-offset: -3px;
		}

		/* Other links, buttons and the details stay clickable above the card link. */
		.card-line :global(a),
		.card-actions,
		.card-toggle,
		.card-details {
			position: relative;
			z-index: 1;
		}

		.card-title {
			font-size: 1rem;
			font-weight: 600;
			line-height: 1.5rem;
			overflow-wrap: anywhere;
		}

		.card-title :global(a) {
			color: var(--color-text);
			text-decoration: none;
		}

		/* Without the chevron of internal links, the colour shows that the title is a link. */
		.card-title :global(a[rel~='external']) {
			color: var(--color-primary);
		}

		.card-description {
			overflow: hidden;
			color: var(--color-text-muted);
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.card-line {
			min-width: 0;
			overflow-wrap: anywhere;
		}

		.card-line-label {
			margin-right: 0.375rem;
			color: var(--color-text-muted);
			font-size: 0.8125rem;
		}

		.card-meta {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem 1rem;
			margin-top: 0.25rem;
			font-size: 0.8125rem;
		}

		.card-meta :global(.badge) {
			background: var(--color-surface-raised);
			color: var(--color-text);
			font-size: 0.8125rem;
			line-height: 1.25rem;
		}

		.count {
			color: var(--color-text-muted);
		}

		.count strong {
			color: var(--color-text);
		}

		.count.zero strong {
			color: var(--color-text-muted);
		}

		.chevron {
			position: absolute;
			top: 50%;
			right: calc(var(--container-padding) - 0.25rem);
			display: flex;
			color: var(--color-text-muted);
			transform: translateY(-50%);
			pointer-events: none;
		}

		.card-actions {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem;
			margin: 0.375rem 0 0 -0.5rem;
		}

		.card-toggle {
			position: absolute;
			top: 0.75rem;
			right: calc(var(--container-padding) - 0.5rem);
		}

		.card-toggle .toggle {
			width: 2.75rem;
			height: 2.75rem;
			border-radius: 50%;
		}

		.card-details {
			margin-top: 0.75rem;
			margin-right: -2.5rem;
		}

		.cards .empty {
			padding: 2rem var(--container-padding);
			color: var(--color-text-muted);
			text-align: center;
		}

		/* Room below the last card, so the floating button does not cover it. */
		.table:has(.action) .cards {
			padding-bottom: 5.5rem;
		}

		/* The action floats in the bottom right corner, above the home indicator of phones. */
		.action {
			position: fixed;
			right: var(--container-padding);
			bottom: calc(1rem + env(safe-area-inset-bottom));
			z-index: 2;
		}

		.action :global(.button) {
			height: 3.5rem;
			padding: 0 1.25rem 0 1rem;
			border-radius: 1rem;
			background: var(--color-primary-container);
			color: var(--color-on-primary-container);
			font-size: 1rem;
			box-shadow:
				0 1px 3px rgb(16 38 74 / 0.2),
				0 4px 12px rgb(16 38 74 / 0.15);
		}

		.action :global(.button:hover) {
			background: var(--color-primary-container);
			box-shadow:
				0 2px 4px rgb(16 38 74 / 0.25),
				0 6px 16px rgb(16 38 74 / 0.2);
		}
	}

	/* Row selection. */
	.select-column {
		width: 2.5rem;
	}

	.select-cell {
		padding-inline: 0.5rem 0;
		text-align: center;
	}

	input[type='checkbox'] {
		width: 1rem;
		height: 1rem;
		margin: 0;
		vertical-align: middle;
		accent-color: var(--color-primary);
		cursor: pointer;
	}

	/* Emphasized rows, e.g. your own runs: a tint and a bar at the start. */
	tbody tr.highlight,
	tbody tr.highlight:hover {
		--row-tint: var(--color-primary-tint-subtle);
	}

	tbody tr.highlight td:first-child {
		box-shadow: inset 3px 0 0 var(--color-primary);
	}

	@media (width < 760px) {
		.card.selectable {
			padding-left: calc(var(--container-padding) + 2rem);
		}

		.card-select {
			position: absolute;
			top: 1.125rem;
			left: var(--container-padding);
			z-index: 1;
		}

		.card-select input {
			width: 1.25rem;
			height: 1.25rem;
		}

		.card.highlight {
			background: var(--color-primary-tint-subtle);
			box-shadow: inset 3px 0 0 var(--color-primary);
		}
	}
</style>
