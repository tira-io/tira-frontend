<!--
	@component
	Precision against recall: the compared systems in color with their names, all other systems of
	the dataset in gray, and dashed curves of equal F1 in the background.
-->
<script lang="ts">
	import type { ChartConfiguration, Plugin } from 'chart.js';
	import type { LeaderboardEntry } from '#lib/data/index.ts';
	import { axisMax, isoF1Curve, isoF1Levels, OTHER_COLOR } from '#lib/leaderboard/compare.ts';
	import { f1, formatScore, type PrecisionRecallPair } from '#lib/leaderboard/leaderboard.ts';
	import { chart, themeDefaults } from '../charts/chart.svelte.ts';

	let {
		pair,
		systems,
		others
	}: {
		pair: PrecisionRecallPair;
		systems: readonly { entry: LeaderboardEntry; label: string; color: string }[];
		/** The other runs on the dataset, for context. */
		others: readonly LeaderboardEntry[];
	} = $props();

	let canvas: HTMLCanvasElement | undefined = $state();

	/** Drawing order of the dataset kinds (lower is on top); the annotations tell them apart by it. */
	const ORDER = { system: 1, other: 2 } as const;

	type Point = { x: number; y: number; name: string };
	const pointOf = (entry: LeaderboardEntry, name: string): Point | undefined => {
		const x = entry.scores[pair.recall.key];
		const y = entry.scores[pair.precision.key];
		return x === undefined || y === undefined ? undefined : { x, y, name };
	};
	const isPoint = (point: Point | undefined): point is Point => point !== undefined;

	const summary = $derived(
		`Scatter plot of ${pair.precision.label} against ${pair.recall.label}: ` +
			systems
				.map(({ entry, label }) => {
					const point = pointOf(entry, label);
					return point
						? `${label} at recall ${formatScore(point.x)}, precision ${formatScore(point.y)}`
						: `${label} without scores`;
				})
				.join('; ') +
			`; ${others.length} other systems in gray.`
	);

	/**
	 * Annotations: dashed curves of equal F1 behind the points (they are a reading aid, not data),
	 * and the names of the compared systems next to their points.
	 */
	function annotations(levels: readonly number[], maxX: number, maxY: number): Plugin<'scatter'> {
		return {
			id: 'annotations',
			beforeDatasetsDraw(instance) {
				const { ctx, chartArea, scales } = instance;
				const theme = themeDefaults(instance.canvas);
				ctx.save();
				ctx.strokeStyle = theme.muted;
				ctx.fillStyle = theme.muted;
				ctx.lineWidth = 1;
				ctx.setLineDash([4, 4]);
				ctx.font = `11px ${theme.font}`;
				ctx.textAlign = 'right';
				ctx.textBaseline = 'bottom';
				for (const f of levels) {
					const points = isoF1Curve(f, maxX, maxY).map(({ x, y }) => ({
						x: scales.x.getPixelForValue(x),
						y: scales.y.getPixelForValue(y)
					}));
					if (points.length < 2) continue;
					ctx.beginPath();
					points.forEach(({ x, y }, index) => (index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
					ctx.stroke();
					const end = points[points.length - 1];
					ctx.fillText(
						`F1 = ${f.toFixed(1)}`,
						Math.min(end.x, chartArea.right) - 2,
						Math.max(end.y, chartArea.top + 12) - 4
					);
				}
				ctx.restore();
			},
			afterDatasetsDraw(instance) {
				const { ctx } = instance;
				const theme = themeDefaults(instance.canvas);
				ctx.save();
				ctx.fillStyle = theme.text;
				ctx.font = `600 12px ${theme.font}`;
				ctx.textBaseline = 'middle';
				instance.data.datasets.forEach((dataset, index) => {
					if (dataset.order !== ORDER.system) return;
					instance.getDatasetMeta(index).data.forEach((element, pointIndex) => {
						ctx.fillText((dataset.data[pointIndex] as Point).name, element.x + 12, element.y);
					});
				});
				ctx.restore();
			}
		};
	}

	function config() {
		const theme = canvas ? themeDefaults(canvas) : themeDefaults(document.body);
		const selected = systems
			.map(({ entry, label, color }) => ({ point: pointOf(entry, label), color }))
			.filter((item) => item.point !== undefined);
		const background = others.map((entry) => pointOf(entry, entry.team.name)).filter(isPoint);
		const all = [...selected.map((s) => s.point as Point), ...background];
		const maxX = axisMax(all.map((p) => p.x));
		const maxY = axisMax(all.map((p) => p.y));
		const axis = (title: string, max: number) => ({
			min: 0,
			max,
			title: {
				display: true,
				text: title,
				color: theme.text,
				font: { family: theme.font, size: 12 }
			},
			grid: { color: theme.grid },
			border: { color: theme.grid },
			ticks: { color: theme.muted, font: { family: theme.font, size: 11 }, stepSize: 0.1 }
		});

		const result: ChartConfiguration<'scatter', Point[] | { x: number; y: number }[]> = {
			type: 'scatter',
			data: {
				datasets: [
					{
						label: 'Other systems on this dataset',
						data: background,
						backgroundColor: OTHER_COLOR,
						pointRadius: 4,
						pointHoverRadius: 6,
						order: ORDER.other
					},
					...selected.map(({ point, color }) => ({
						label: point?.name,
						data: [point as Point],
						backgroundColor: color,
						// A 2px surface ring keeps overlapping points apart.
						borderColor: theme.surface,
						borderWidth: 2,
						pointRadius: 8,
						pointHoverRadius: 10,
						order: ORDER.system
					}))
				]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				layout: { padding: { right: 8 } },
				scales: { x: axis(pair.recall.label, maxX), y: axis(pair.precision.label, maxY) },
				plugins: {
					tooltip: {
						callbacks: {
							label: (item: { raw: unknown }) => {
								const { x, y, name } = item.raw as Point;
								return `${name}: recall ${formatScore(x)}, precision ${formatScore(y)}, F1 ${formatScore(f1(y, x))}`;
							}
						}
					}
				}
			},
			plugins: [annotations(isoF1Levels(maxX, maxY), maxX, maxY)]
		};
		return result;
	}
</script>

<!-- The canvas is an image to assistive technology, described by a text summary. -->
<div class="frame" role="img" aria-label={summary}>
	<canvas bind:this={canvas} aria-hidden="true" {@attach chart(config)}></canvas>
</div>

<style>
	.frame {
		position: relative;
		height: 26rem;
	}
</style>
