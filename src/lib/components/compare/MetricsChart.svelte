<!--
	@component
	Grouped bars: one group per measure, one bar per compared system. The canvas has a text summary;
	the full values are in the table view of the compare page.
-->
<script lang="ts">
	import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
	import { axisMax, splitLabel } from '#lib/leaderboard/compare.ts';
	import { formatScore } from '#lib/leaderboard/leaderboard.ts';
	import { chart, themeDefaults } from '../charts/chart.svelte.ts';

	let {
		measures,
		systems
	}: {
		measures: readonly Measure[];
		systems: readonly { entry: LeaderboardEntry; label: string; color: string }[];
	} = $props();

	let canvas: HTMLCanvasElement | undefined = $state();
	const summary = $derived(
		`Bar chart of ${measures.length} measures for ${systems.map((s) => s.label).join(', ')}.`
	);

	function config() {
		const theme = canvas ? themeDefaults(canvas) : themeDefaults(document.body);
		const values = systems.flatMap(({ entry }) =>
			measures.map((m) => entry.scores[m.key]).filter((v) => v !== undefined)
		);
		return {
			type: 'bar' as const,
			data: {
				labels: measures.map((m) => splitLabel(m.label)),
				datasets: systems.map(({ entry, label, color }) => ({
					label,
					data: measures.map((m) => entry.scores[m.key] ?? null),
					backgroundColor: color,
					// A 2px surface gap between neighboring bars, rounded data ends.
					borderColor: theme.surface,
					borderWidth: { left: 1, right: 1 },
					borderSkipped: 'bottom' as const,
					borderRadius: { topLeft: 4, topRight: 4 },
					categoryPercentage: 0.6,
					barPercentage: 0.9,
					maxBarThickness: 48
				}))
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				interaction: { mode: 'index' as const, intersect: false },
				font: { family: theme.font },
				scales: {
					x: {
						grid: { display: false },
						border: { color: theme.grid },
						ticks: { color: theme.text, font: { family: theme.font, size: 11 } }
					},
					y: {
						min: 0,
						max: axisMax(values),
						grid: { color: theme.grid },
						border: { display: false },
						ticks: { color: theme.muted, font: { family: theme.font, size: 11 }, maxTicksLimit: 6 }
					}
				},
				plugins: {
					tooltip: {
						callbacks: {
							title: (items: { label: string }[]) => items[0]?.label.replace(',', '-') ?? '',
							label: (item: { dataset: { label?: string }; raw: unknown }) =>
								`${item.dataset.label}: ${formatScore(item.raw as number | undefined)}`
						}
					}
				}
			}
		};
	}
</script>

<!-- The canvas is an image to assistive technology, described by a text summary. -->
<div class="frame" role="img" aria-label={summary}>
	<canvas bind:this={canvas} aria-hidden="true" {@attach chart(config)}></canvas>
</div>

<style>
	.frame {
		position: relative;
		height: 22rem;
	}
</style>
