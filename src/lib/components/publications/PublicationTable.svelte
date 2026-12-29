<!--
	@component
	A table of publications. The page chooses the columns (see `columns.ts`); how their cells look is
	the same everywhere. Every other property goes to `Table`.
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type { EventId, Publication, TiraEvent } from '#lib/data/index.ts';
	import { readingUrl, RELATION_LABELS } from '#lib/events/publications.ts';
	import EventPills from '../events/EventPills.svelte';
	import CellBadge from '../table/CellBadge.svelte';
	import { cellValues } from '../table/filtering.ts';
	import MutedText from '../table/MutedText.svelte';
	import Table from '../table/Table.svelte';
	import TitleCell from '../table/TitleCell.svelte';
	import type { Column, Filter, SortState } from '../table/types.ts';
	import { eventsOf } from './columns.ts';
	import PublicationLinks from './PublicationLinks.svelte';

	type TableProps = ComponentProps<typeof Table<Publication>>;

	/** Venues of at most this many characters stay on one line; a long title wraps instead. */
	const SHORT_VENUE_LENGTH = 28;

	/** Overview papers stand out; citing TIRA is marked differently from citing a task. */
	const RELATION_TONES: Record<string, ComponentProps<typeof CellBadge>['tone']> = {
		[RELATION_LABELS.overview]: 'strong',
		[RELATION_LABELS.tira]: 'accent'
	};

	let {
		columns,
		publications,
		events = new Map(),
		sort = $bindable(null),
		filters = $bindable([]),
		...rest
	}: {
		columns: Column<Publication>[];
		/** Without them, the table shows its loading state. */
		publications?: Publication[];
		/** The events an `event` column names. */
		events?: ReadonlyMap<EventId, TiraEvent>;
		sort?: SortState;
		filters?: Filter[];
	} & Omit<
		TableProps,
		'columns' | 'rows' | 'rowKey' | 'loading' | 'cell' | 'sort' | 'filters'
	> = $props();
</script>

<Table
	{columns}
	rows={publications ?? []}
	loading={!publications}
	rowKey={(publication) => publication.id}
	wrap
	bind:sort
	bind:filters
	{...rest}
>
	{#snippet cell({ row, column, text })}
		{#if column.id === 'title'}
			<TitleCell
				{text}
				externalHref={readingUrl(row)}
				detail={column.description?.(row, undefined)}
			/>
		{:else if column.id === 'type' || column.id === 'relation'}
			<span class="badges">
				{#each cellValues(column, row) as label (label)}
					<CellBadge text={label} tone={RELATION_TONES[label]} />
				{/each}
			</span>
		{:else if column.id === 'event'}
			{@const named = eventsOf(row, events)}
			{#if named.length > 0}
				<EventPills events={named} />
			{:else}
				<MutedText text="No event" muted="No event" />
			{/if}
		{:else if column.id === 'links'}
			<PublicationLinks publication={row} />
		{:else if column.id === 'venue'}
			<span class={{ short: text.length <= SHORT_VENUE_LENGTH }}>
				<MutedText {text} muted={text} />
			</span>
		{:else}
			{text}
		{/if}
	{/snippet}
</Table>

<style>
	.badges {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}

	/* The labels are few and short, so they are never cut off. */
	.badges > :global(.badge) {
		min-width: max-content;
	}

	@media (width >= 1000px) {
		.short {
			white-space: nowrap;
		}
	}
</style>
