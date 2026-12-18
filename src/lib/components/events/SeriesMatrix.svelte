<!--
	@component
	Event series by year: a row per series, a column per year, and a link for every edition with its
	number of overview papers. Wider than the screen, it scrolls sideways and starts at the latest year.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { TiraEvent } from '#lib/data/index.ts';
	import { groupBySeries, yearsOf } from '#lib/events/events.ts';
	import { formatCount } from '#lib/format.ts';
	import Link from '../link/Link.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { varyingWidth } from '../skeleton/skeleton.ts';

	let {
		events
	}: {
		/** Without them, the matrix shows its loading state. */
		events?: readonly TiraEvent[];
	} = $props();

	const series = $derived(groupBySeries(events ?? []));
	const years = $derived(yearsOf((events ?? []).filter((event) => event.series !== undefined)));

	const plural = (count: number, noun: string) =>
		`${formatCount(count)} ${noun}${count === 1 ? '' : 's'}`;

	/** E.g. "PAN @ CLEF 2026, Jena". */
	const nameAndCity = ({ name, location }: TiraEvent) =>
		location ? `${name}, ${location.city}` : name;

	function scrollToEnd(scroller: HTMLElement) {
		scroller.scrollLeft = scroller.scrollWidth;
	}
</script>

{#if !events}
	<div class="matrix loading" aria-hidden="true">
		{#each { length: 5 }, index (index)}
			<Skeleton width={varyingWidth(index, 40, 95)} height="2rem" />
		{/each}
	</div>
{:else}
	<div class="matrix" {@attach scrollToEnd}>
		<table>
			<caption class="sr-only">Overview papers of every event series by year</caption>
			<thead>
				<tr>
					<th scope="col" class="series">Series</th>
					{#each years as year (year)}
						<th scope="col">{year}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each series as { name, venue, editionCount, byYear } (name)}
					<tr>
						<th scope="row" class="series">
							<span class="name">{name}</span>
							<span class="editions">
								{venue ? `at ${venue}, ` : ''}{plural(editionCount, 'edition')}
							</span>
						</th>
						{#each years as year (year)}
							<td>
								{#each byYear.get(year) ?? [] as event (event.id)}
									<Link
										href={resolve('/events/[id]', { id: event.id })}
										title={nameAndCity(event)}
										aria-label="{nameAndCity(event)}: {plural(
											event.overviewPaperCount,
											'overview paper'
										)}"
									>
										{event.overviewPaperCount}
									</Link>
								{/each}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.matrix {
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		overflow-x: auto;
		/* Takes the width there is, but does not ask for more: its columns would fill any screen. */
		contain: inline-size;
	}

	.loading {
		display: grid;
		gap: 1rem;
		padding: 1rem;
	}

	/* Separate borders, because collapsed ones do not stick with the first column. */
	table {
		width: 100%;
		min-width: 62rem;
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
	}

	th,
	td {
		padding: 0.5rem 0.25rem;
		border-bottom: 1px solid var(--color-surface-mid);
		text-align: center;
	}

	tbody tr:last-child > * {
		border-bottom: 0;
	}

	thead th {
		padding-block: 0.375rem;
		border-bottom-color: var(--color-outline-variant);
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.25rem;
	}

	/* Stays in view while the years scroll. */
	.series {
		position: sticky;
		left: 0;
		z-index: 1;
		width: 12rem;
		padding-left: 1rem;
		background: var(--color-surface-raised);
		text-align: start;
	}

	thead .series {
		background: var(--color-surface-low);
	}

	.name,
	.editions {
		display: block;
		line-height: 1.25rem;
	}

	.name {
		font-weight: 700;
	}

	.editions {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 400;
	}

	td :global(a) {
		display: block;
		max-width: 3.25rem;
		margin-inline: auto;
		border-radius: 0.625rem;
		color: var(--color-text);
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: 2rem;
		text-decoration: none;
	}

	td :global(a + a) {
		margin-top: 0.25rem;
	}

	td :global(a:hover) {
		background: var(--color-surface-mid);
		text-decoration: underline;
	}

	@media (width < 760px) {
		.series {
			width: 9.5rem;
		}
	}
</style>
