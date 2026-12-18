<script lang="ts">
	import { page } from '$app/state';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import EventsHeader from '#lib/components/events/EventsHeader.svelte';
	import CompactSelect from '#lib/components/form/CompactSelect.svelte';
	import GrowingContent from '#lib/components/layout/GrowingContent.svelte';
	import {
		eventColumn,
		linksColumn,
		relationColumn,
		seriesColumn,
		titleColumn,
		venueColumn,
		yearColumn
	} from '#lib/components/publications/columns.ts';
	import PublicationFilters from '#lib/components/publications/PublicationFilters.svelte';
	import PublicationTable from '#lib/components/publications/PublicationTable.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import type { Filter, SortState } from '#lib/components/table/types.ts';
	import type { EventId, Publication, TiraEvent } from '#lib/data/index.ts';
	import { groupBySeries, yearsOf } from '#lib/events/events.ts';
	import { newestPublicationsFirst } from '#lib/events/publications.ts';
	import { formatCount } from '#lib/format.ts';
	import type { PageProps } from './$types';

	type Content = { publications: Publication[]; events: TiraEvent[] };
	type Order = 'newest' | 'oldest' | 'title';

	const ORDERS: Record<Order, SortState> = {
		newest: { columnId: 'year', direction: 'desc' },
		oldest: { columnId: 'year', direction: 'asc' },
		title: { columnId: 'title', direction: 'asc' }
	};
	const ORDER_OPTIONS: { value: Order; label: string }[] = [
		{ value: 'newest', label: 'Newest first' },
		{ value: 'oldest', label: 'Oldest first' },
		{ value: 'title', label: 'Title' }
	];

	let { data }: PageProps = $props();

	let order: Order = $state('newest');
	let filters: Filter[] = $state([]);

	/** The hidden columns are for the filters: the year and the venue stand below the title. */
	function columnsFor(events: ReadonlyMap<EventId, TiraEvent>) {
		return [
			titleColumn({
				description: ({ year, venue }) => (venue ? `${year}, ${venue}` : String(year)),
				// The order is chosen in the toolbar, which also offers the year.
				sortable: false
			}),
			relationColumn(),
			eventColumn(events),
			linksColumn(),
			venueColumn({ hidden: true }),
			yearColumn({ hidden: true, card: undefined }),
			seriesColumn(events, { hidden: true })
		];
	}
</script>

<svelte:head>
	<title>Publications · TIRA</title>
</svelte:head>

{#await data.content}
	{@render body()}
{:then content}
	{@render body(content)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The publications, or their loading state when `content` is undefined. -->
{#snippet body(content?: Content)}
	{@const events = new Map(content?.events.map((event) => [event.id, event]))}
	<div class="container container--fluid">
		<GrowingContent>
			<EventsHeader heading="Publications">
				{#snippet figures()}
					<p class="figures">
						{#if content}
							<strong>{formatCount(content.publications.length)}</strong>
						{:else}
							<Skeleton width="4ch" />
						{/if}
						papers from TIRA events or citing them
					</p>
				{/snippet}
			</EventsHeader>

			<div class="catalog">
				<PublicationFilters
					bind:filters
					series={groupBySeries(content?.events ?? []).map(({ name }) => name)}
					years={yearsOf(content?.publications ?? [])}
				/>
				<PublicationTable
					columns={columnsFor(events)}
					publications={content && newestPublicationsFirst(content.publications)}
					{events}
					label="Publications"
					searchPlaceholder="Search titles and events, e.g. venue:EMNLP"
					compactSearchPlaceholder="Filter by title"
					emptyText="No publications yet."
					pageSize={25}
					sort={ORDERS[order]}
					bind:filters
				>
					{#snippet toolbarEnd()}
						<CompactSelect label="Sort" options={ORDER_OPTIONS} bind:value={order} />
					{/snippet}
				</PublicationTable>
			</div>
		</GrowingContent>
	</div>
{/snippet}

<style>
	.figures {
		margin: 0;
		color: var(--color-text-muted);
	}

	.figures strong {
		color: var(--color-text);
	}

	.catalog {
		display: grid;
		grid-template-columns: 14rem minmax(0, 1fr);
		align-items: start;
		gap: 1.5rem;
		max-width: var(--content-max-width);
		margin-bottom: 2rem;
	}

	/* Matches `PublicationFilters`, which fold behind a button. */
	@media (width < 1000px) {
		.catalog {
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
		}
	}
</style>
