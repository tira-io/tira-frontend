<!--
	@component
	Filters of the publication catalog beside its table. They set the same filters as the search bar
	(exact values of a column, a range of years), so both always agree, and so does the URL.
	On narrow screens they fold behind a button.
-->
<script lang="ts">
	import { PUBLICATION_PLATFORM_LABELS } from '#lib/data/labels.ts';
	import { PUBLICATION_PLATFORMS } from '#lib/data/model.ts';
	import { OTHER_SERIES } from '#lib/events/events.ts';
	import { RELATION_LABELS } from '#lib/events/publications.ts';
	import CheckboxGroup from '../form/CheckboxGroup.svelte';
	import CompactSelect from '../form/CompactSelect.svelte';
	import { toFilter, toggleFilter } from '../table/filtering.ts';
	import type { Filter } from '../table/types.ts';

	type FilterGroup = {
		columnId: string;
		label: string;
		options: readonly { value: string; label: string }[];
	};

	const RELATION_GROUP: FilterGroup = {
		columnId: 'relation',
		label: 'Relation to TIRA',
		options: [
			{ value: RELATION_LABELS.overview, label: 'Overview paper' },
			{ value: RELATION_LABELS.participant, label: 'Participant paper' },
			{ value: RELATION_LABELS.citing, label: 'Cites a TIRA task' },
			{ value: RELATION_LABELS.tira, label: 'Cites TIRA' }
		]
	};
	const LINKS_GROUP: FilterGroup = {
		columnId: 'links',
		label: 'Available as',
		options: PUBLICATION_PLATFORMS.map((platform) => {
			const label = PUBLICATION_PLATFORM_LABELS[platform];
			return { value: label, label };
		})
	};

	let {
		filters = $bindable(),
		series,
		years
	}: {
		filters: Filter[];
		/** Names of the event series. */
		series: readonly string[];
		/** All years, ascending. */
		years: readonly number[];
	} = $props();

	const id = $props.id();
	/** Only matters on narrow screens; on wide ones the filters are always there. */
	let isOpen = $state(false);

	const seriesGroup: FilterGroup = $derived({
		columnId: 'series',
		label: 'Series',
		options: [
			...series.map((name) => ({ value: name, label: name })),
			{ value: OTHER_SERIES, label: 'Other events' }
		]
	});
	const yearOptions = $derived(years.map((year) => ({ value: String(year), label: String(year) })));
	const firstYear = $derived(String(years[0] ?? ''));
	const lastYear = $derived(String(years.at(-1) ?? ''));
	const range = $derived.by(() => {
		const [from = firstYear, to = lastYear] = filters.find(isRange)?.value.split('..') ?? [];
		return { from, to };
	});

	function exact(columnId: string, value: string): Filter {
		return toFilter(columnId, 'equals', value);
	}

	function isRange({ columnId, operator }: Filter): boolean {
		return columnId === 'year' && operator === 'range';
	}

	/** The full range is no filter. A start after the end moves the end, and the other way round. */
	function setRange(from: string, to: string) {
		const others = filters.filter((filter) => !isRange(filter));
		const isFullRange = from === firstYear && to === lastYear;
		filters = isFullRange ? others : [...others, toFilter('year', 'range', `${from}..${to}`)];
	}

	function setFrom(from: string) {
		setRange(from, from > range.to ? from : range.to);
	}

	function setTo(to: string) {
		setRange(to < range.from ? to : range.from, to);
	}
</script>

{#snippet group({ columnId, label, options }: FilterGroup)}
	<CheckboxGroup
		{label}
		{options}
		checked={(value) => filters.some((filter) => filter.id === exact(columnId, value).id)}
		ontoggle={(value) => (filters = toggleFilter(filters, exact(columnId, value)))}
	/>
{/snippet}

<aside aria-label="Filters">
	<button
		type="button"
		class="toggle"
		aria-expanded={isOpen}
		aria-controls={id}
		onclick={() => (isOpen = !isOpen)}
	>
		{isOpen ? 'Hide filters' : 'Show filters'}
	</button>
	<div {id} class={['groups', { open: isOpen }]}>
		{@render group(RELATION_GROUP)}
		{@render group(seriesGroup)}
		<div role="group" aria-labelledby="{id}-year">
			<p id="{id}-year" class="title">Year</p>
			<div class="years">
				<CompactSelect
					label="From year"
					hideLabel
					options={yearOptions}
					bind:value={() => range.from, setFrom}
				/>
				<span>to</span>
				<CompactSelect
					label="To year"
					hideLabel
					options={yearOptions}
					bind:value={() => range.to, setTo}
				/>
			</div>
		</div>
		{@render group(LINKS_GROUP)}
	</div>
</aside>

<style>
	.groups {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.title {
		margin: 0 0 0.375rem;
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 1.25rem;
	}

	.years {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.years :global(label) {
		flex: 1;
	}

	.toggle {
		display: none;
	}

	@media (width < 1000px) {
		.toggle {
			display: block;
			height: 2.25rem;
			padding: 0 1rem;
			border: 1px solid var(--color-outline);
			border-radius: 1.125rem;
			background: transparent;
			color: var(--color-primary);
			font-size: 0.875rem;
			font-weight: 600;
			cursor: pointer;
		}

		.groups {
			display: none;
		}

		.groups.open {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
			margin-top: 1rem;
		}
	}
</style>
