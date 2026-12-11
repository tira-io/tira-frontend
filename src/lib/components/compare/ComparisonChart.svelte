<!--
	@component
	The chart of a comparison, interactive and as wide as its frame: grouped bars of all measures, or
	precision against recall. Used by the compare view and by embedded charts.
-->
<script lang="ts">
	import type { ShownChart } from '#lib/leaderboard/compare.ts';
	import MetricsChart from './MetricsChart.svelte';
	import PrecisionRecallChart from './PrecisionRecallChart.svelte';

	let { chart }: { chart: ShownChart } = $props();
</script>

{#if chart.kind === 'precision-recall'}
	<PrecisionRecallChart pair={chart.pair} systems={chart.systems} others={chart.others} />
{:else}
	<MetricsChart measures={chart.measures} systems={chart.systems} />
{/if}
