<!--
	@component
	All events, the latest first, or the loading state without `events`.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { TiraEvent } from '#lib/data/index.ts';
	import { formatLocation, newestFirst, seriesName } from '#lib/events/events.ts';
	import { formatDayRange } from '#lib/format.ts';
	import Abbreviated from '../abbreviated/Abbreviated.svelte';
	import Link from '../link/Link.svelte';
	import { NOT_LISTED } from '../table/columns.ts';
	import Table from '../table/Table.svelte';
	import type { Column, SortState } from '../table/types.ts';

	let { events }: { events?: readonly TiraEvent[] } = $props();

	function locationText({ location }: TiraEvent) {
		return location && formatLocation(location);
	}

	const columns: Column<TiraEvent>[] = [
		{
			id: 'event',
			label: 'Event',
			value: (event) => event.name,
			searchText: (event) => `${event.name} ${event.fullName ?? ''}`,
			// The table starts with the latest events; a list of names would mix the years.
			sortValue: (event) => event.year,
			href: (event) => resolve('/events/[id]', { id: event.id }),
			description: (event) => event.fullName
		},
		{ id: 'series', label: 'Series', type: 'enum', value: seriesName },
		{
			id: 'dates',
			label: 'Dates',
			value: (event) => event.dates?.start ?? '',
			text: (event) => (event.dates ? formatDayRange(event.dates) : NOT_LISTED)
		},
		{
			id: 'location',
			label: 'Location',
			value: (event) => locationText(event) ?? '',
			text: (event) => locationText(event) ?? NOT_LISTED
		},
		{
			id: 'overview-papers',
			label: 'Overview papers',
			type: 'number',
			value: (event) => event.overviewPaperCount
		},
		{
			id: 'year',
			label: 'Year',
			type: 'number',
			value: (event) => event.year,
			hidden: true
		}
	];

	let sort: SortState = $state({ columnId: 'event', direction: 'desc' });
</script>

<Table
	{columns}
	rows={newestFirst(events ?? [])}
	loading={!events}
	rowKey={(event) => event.id}
	label="Events"
	searchPlaceholder="Search events or filter by column, e.g. series:PAN year:>2020"
	compactSearchPlaceholder="Filter by event name"
	emptyText="No events yet."
	limit={20}
	bind:sort
>
	{#snippet cell({ row, column, value, text, href })}
		{#if column.id === 'event' && href}
			<span class="event">
				<strong><Link {href}><Abbreviated {text} /></Link></strong>
				{#if row.fullName}<span class="full-name"><Abbreviated text={row.fullName} /></span>{/if}
			</span>
		{:else}
			<Abbreviated {text} muted={value === '' ? text : undefined} />
		{/if}
	{/snippet}
</Table>

<style>
	.event {
		display: flex;
		gap: 0.5rem;
		min-width: 0;
	}

	strong {
		flex: none;
		font-weight: 600;
	}

	.full-name {
		display: flex;
		min-width: 0;
		color: var(--color-text-muted);
	}
</style>
