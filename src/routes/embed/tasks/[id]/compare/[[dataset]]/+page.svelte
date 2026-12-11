<!--
	A comparison chart for other websites, framed by them (see `#lib/components/charts/embed.ts`).
	Read-only and without the session: no actions, and every link opens TIRA in a new tab.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { chartQuery } from '#lib/components/charts/embed.ts';
	import EmbedWatermark from '#lib/components/charts/EmbedWatermark.svelte';
	import ComparisonChart from '#lib/components/compare/ComparisonChart.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import {
		combineStreamed,
		type Leaderboard,
		type Task,
		type TaskDataset
	} from '#lib/data/index.ts';
	import {
		assignSlots,
		defaultSystems,
		parseChartKind,
		shownChart
	} from '#lib/leaderboard/compare.ts';
	import { parseSystems } from '#lib/leaderboard/leaderboard.ts';
	import { withQuery } from '#lib/paths.ts';
	import type { PageProps } from './$types';

	type Content = {
		task: Task;
		datasets: TaskDataset[];
		datasetId: string | undefined;
		leaderboard: Leaderboard | undefined;
	};

	let { data }: PageProps = $props();

	const content = $derived(combineStreamed<Content>(data));
	const query = $derived(page.url.searchParams);
	const kind = $derived(parseChartKind(query.get('chart')));
	// `null` without the parameter: then the first pair.
	const family = $derived(query.get('family') ?? undefined);

	/** The systems of the query that are on the leaderboard, or the best two. */
	function systemsOf(leaderboard: Leaderboard): string[] {
		const ids = new Set(leaderboard.entries.map((entry) => entry.id));
		const fromUrl = parseSystems(query.get('systems')).filter((id) => ids.has(id));
		return fromUrl.length > 0
			? fromUrl
			: defaultSystems(leaderboard.entries, leaderboard.measures, leaderboard.defaultSort?.measure);
	}

	/** The same comparison on TIRA, absolute: the frame's own origin, not the embedding page's. */
	function comparisonUrl(datasetId: string | undefined, systems: string[]): string {
		const path = resolve('/tasks/[id]/compare/[[dataset]]', {
			id: encodeURIComponent(page.params.id ?? ''),
			dataset: datasetId === undefined ? undefined : encodeURIComponent(datasetId)
		});
		return new URL(withQuery(path, chartQuery({ systems, kind, family })), page.url.origin).href;
	}
</script>

<svelte:head>
	<title>TIRA chart</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="embed">
	{#await content}
		<p class="sr-only" role="status">Loading the chart…</p>
		<div class="chart" aria-hidden="true"><Skeleton block width="100%" height="100%" /></div>
	{:then { task, datasets, datasetId, leaderboard }}
		{@const dataset = datasets.find((d) => d.id === datasetId)}
		{@const source = [task.name, dataset?.name ?? datasetId].filter(Boolean).join(' · ')}
		{#if !leaderboard || leaderboard.entries.length === 0}
			<p class="message">No public results to show yet.</p>
			<EmbedWatermark href={comparisonUrl(datasetId, [])} {source} />
		{:else}
			{@const systems = systemsOf(leaderboard)}
			{@const chart = shownChart(
				leaderboard,
				systems,
				assignSlots(new Map(), systems),
				kind,
				family
			)}
			<div class="chart"><ComparisonChart {chart} /></div>
			<EmbedWatermark href={comparisonUrl(datasetId, systems)} {source} />
		{/if}
	{:catch reason}
		{@const { status } = errorFromReason(reason)}
		<p class="message">
			{status === 404 ? 'This chart does not exist.' : 'This chart could not be loaded.'}
		</p>
		<EmbedWatermark href={new URL(resolve('/'), page.url.origin).href} />
	{/await}
</div>

<style>
	/* The frame is the page: no margins, the chart fills it, the mark sits below. */
	:global(html:has(.embed)),
	:global(body:has(.embed)) {
		margin: 0;
		background: #fff;
	}

	.embed {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		min-height: 100dvh;
		padding: 0.5rem 0.75rem;
		background: #fff;
	}

	.chart {
		flex: 1;
		min-height: 0;
	}

	/* The scatter plot has a natural width: centered in the frame. */
	.chart :global(.frame) {
		margin-inline: auto;
	}

	.message {
		flex: 1;
		display: grid;
		place-items: center;
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		text-align: center;
	}
</style>
