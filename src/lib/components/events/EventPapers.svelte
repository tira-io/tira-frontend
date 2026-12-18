<!--
	@component
	The papers of an event, all or of one type, or their loading state without `papers`. Shows the
	first ones; the catalog of publications has the rest.
-->
<script lang="ts">
	import type { Publication, TiraEvent } from '#lib/data/index.ts';
	import { EVENT_RELATION_LABELS } from '#lib/data/labels.ts';
	import { EVENT_RELATIONS, type EventRelation } from '#lib/data/model.ts';
	import { papersByRelation, publicationsPath } from '#lib/events/publications.ts';
	import { formatCount } from '#lib/format.ts';
	import SegmentedControl from '../form/SegmentedControl.svelte';
	import { linksColumn, titleColumn, typeColumn, venueColumn } from '../publications/columns.ts';
	import PublicationTable from '../publications/PublicationTable.svelte';
	import PageSection from '../section/PageSection.svelte';

	let { event, papers }: { event?: TiraEvent; papers?: readonly Publication[] } = $props();

	let shown: EventRelation | 'all' = $state('all');

	const groups = $derived(event && papers && papersByRelation(papers, event.id));
	/** Papers of the event itself come before those citing it. */
	const all = $derived(groups && EVENT_RELATIONS.flatMap((type) => groups[type]));
	const rows = $derived(shown === 'all' ? all : groups?.[shown]);
	const options = $derived([
		{ value: 'all' as const, label: `All ${formatCount(all?.length ?? 0)}` },
		...EVENT_RELATIONS.map((type) => ({
			value: type,
			label: `${EVENT_RELATION_LABELS[type]} ${formatCount(groups?.[type].length ?? 0)}`
		}))
	]);
	const columns = $derived([
		titleColumn(),
		typeColumn(event?.id ?? '', { sortable: false }),
		venueColumn(),
		linksColumn()
	]);
</script>

<PageSection heading="Papers">
	{#snippet aside()}
		{#if groups}<SegmentedControl label="Paper type" {options} bind:value={shown} />{/if}
	{/snippet}
	<PublicationTable
		{columns}
		publications={rows}
		placeholderRows={5}
		label="Papers"
		searchable={false}
		emptyText={shown === 'all'
			? 'No papers yet.'
			: `No ${EVENT_RELATION_LABELS[shown].toLowerCase()} papers yet.`}
		limit={9}
		more={event && { label: 'Show all in Publications', href: publicationsPath(event) }}
	/>
</PageSection>
