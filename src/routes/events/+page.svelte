<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import EventsHeader from '#lib/components/events/EventsHeader.svelte';
	import EventTable from '#lib/components/events/EventTable.svelte';
	import SeriesMatrix from '#lib/components/events/SeriesMatrix.svelte';
	import GrowingContent from '#lib/components/layout/GrowingContent.svelte';
	import PageSection from '#lib/components/section/PageSection.svelte';
	import StatList from '#lib/components/stats/StatList.svelte';
	import type { TiraEvent } from '#lib/data/index.ts';
	import { groupBySeries } from '#lib/events/events.ts';
	import type { PageProps } from './$types';

	type Content = { events: TiraEvent[]; publicationCount: number };

	let { data }: PageProps = $props();

	function statsFor(content?: Content) {
		return [
			{ value: content?.events.length ?? 0, label: 'events' },
			{ value: groupBySeries(content?.events ?? []).length, label: 'series' },
			{
				value: content?.publicationCount ?? 0,
				label: 'publications',
				href: resolve('/events/publications')
			}
		];
	}
</script>

<svelte:head>
	<title>Events · TIRA</title>
</svelte:head>

{#await data.content}
	{@render body()}
{:then content}
	{@render body(content)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The events, or their loading state when `content` is undefined. -->
{#snippet body(content?: Content)}
	{@const otherCount = content?.events.filter(({ series }) => series === undefined).length ?? 0}
	<div class="container container--fluid">
		<GrowingContent>
			<EventsHeader heading="Events" intro="">
				{#snippet figures()}
					<StatList items={statsFor(content)} loading={!content} />
				{/snippet}
			</EventsHeader>

			{#if !content || content.events.length > otherCount}
				<PageSection
					heading="Series by year"
					description="Each filled cell is one edition. The number is how many overview papers it published."
				>
					<SeriesMatrix events={content?.events} />
				</PageSection>
			{/if}

			<PageSection heading="All events" id="all">
				<EventTable events={content?.events} />
			</PageSection>
		</GrowingContent>
	</div>
{/snippet}
