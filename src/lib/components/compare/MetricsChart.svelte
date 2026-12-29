<!--
	@component
	Grouped bars as a figure for a paper: one group per measure, one bar per compared system, values
	above the bars where they fit and the legend below. Heights are linear from 0, or logarithmic
	(`scale="log"`) for measures of very different size, where values of 0 or less get no bar. On screen, hovering a group shows its values
	and hovering a legend entry brings out that system. Pass `size` to draw it at a print size
	without the interactive layer (for exports). The full values are in the table view of the
	compare page.
-->
<script lang="ts">
	import type { Measure } from '#lib/data/index.ts';
	import {
		axisMax,
		logAxis,
		systemColor,
		type ComparedSystem,
		type MetricsScale
	} from '#lib/leaderboard/compare.ts';
	import { bestScores, formatScore } from '#lib/leaderboard/leaderboard.ts';
	import ChartTooltip from '../charts/ChartTooltip.svelte';
	import {
		annotationSize,
		centeredRows,
		FIGURE_FONT,
		GRID,
		INK,
		middle,
		NARROW_FRAME_PX,
		PAPER,
		screenFont,
		strokes,
		textWidth,
		ticks,
		truncate,
		wrapText,
		type FigureSize
	} from '../charts/figure.ts';
	import SystemFills, { systemFill } from '../charts/SystemFills.svelte';

	let {
		measures,
		systems,
		scale = 'linear',
		size
	}: {
		measures: readonly Measure[];
		systems: readonly ComparedSystem[];
		scale?: MetricsScale;
		/**
		 * A fixed print size; without it, the chart fills its frame and is interactive. The figure
		 * grows by a line for each legend row after the first.
		 */
		size?: FigureSize;
	} = $props();

	const uid = $props.id();
	let frameWidth = $state(0);
	let hoveredGroup: number | undefined = $state();
	let hoveredSlot: number | undefined = $state();

	const interactive = $derived(!size);
	const figure: FigureSize = $derived(
		size ?? {
			width: frameWidth,
			height: frameWidth < NARROW_FRAME_PX ? 300 : 360,
			font: screenFont(frameWidth)
		}
	);

	/** Integers (counts) as they are, other values with three decimals like the table. */
	const formatValue = (value: number) =>
		Number.isInteger(value) && Math.abs(value) >= 1 ? String(value) : formatScore(value);
	/**
	 * Measure names turn by 40° where they do not fit under their group on 3 lines, and stand
	 * upright where even turned names would be too close to each other.
	 */
	/** Tick labels of a log axis: plain numbers, and `2e6` or `1e-4` where those get long. */
	const formatPower = (value: number) =>
		value >= 1e5 || value < 1e-3 ? value.toExponential(0).replace('+', '') : String(value);
	const SLANT = (40 * Math.PI) / 180;
	/** The share of its group's width that the bars of a measure take together. */
	const BAR_SHARE = 0.72;
	/** The share of its group's width that the name of a measure may take. */
	const LABEL_SHARE = 0.92;

	const summary = $derived(
		`Bar chart${scale === 'log' ? ' on a logarithmic scale' : ''} of ${measures.length} measures ` +
			`for ${systems.map((s) => s.label).join(', ')}.`
	);

	const layout = $derived.by(() => {
		const { font: f } = figure;
		const stroke = strokes(f);

		const values = systems.flatMap(({ entry }) =>
			measures.map((m) => entry.scores[m.key]).filter((v) => v !== undefined)
		);
		const log = scale === 'log' ? logAxis(values) : undefined;
		const max = log ? log.max : axisMax(values);
		const linear = ticks(max, 5);
		const tickValues = log ? log.ticks : linear.values;
		const tickLabels = log
			? log.ticks.map(formatPower)
			: linear.values.map((v) => v.toFixed(linear.decimals));
		const tickLabelWidth = Math.max(...tickLabels.map((label) => textWidth(label, f)));
		const valueFont = annotationSize(f);
		const widestValue = Math.max(
			textWidth('0.000', valueFont),
			...values.map((value) => textWidth(formatValue(value), valueFont))
		);

		let left = f * 1.1 + f * 0.6 + tickLabelWidth + f * 0.35 + stroke.tick;
		const right = f * 0.6;

		const top = f * 0.8;
		const count = Math.max(1, measures.length);
		const perGroup = Math.max(1, systems.length);

		// On screen the figure is only as wide as its groups need: bars wide enough for their values
		// and measure names that fit on up to 3 lines (up to a limit; longer names are turned). It
		// ends after the plot and sits on the left; narrower windows shrink it.
		const barNeed = (perGroup * Math.max(f * 2, widestValue)) / BAR_SHARE;
		const labelNeed = (label: string) => {
			for (let group = f * 2; group <= f * 10; group += f * 0.5)
				if (wrapText(label, group * LABEL_SHARE, f)) return group;
			return 0;
		};
		const groupNeed = Math.max(barNeed, ...measures.map((m) => labelNeed(m.label)));
		const naturalWidth = Math.ceil(left + Math.max(count * groupNeed, f * 24) + right);
		const width = interactive ? Math.min(figure.width, naturalWidth) : figure.width;

		// The legend under the plot: swatch, gap, name; in centered rows across the figure.
		const swatch = f * 0.85;
		const legendLine = f * 1.5;
		const items = systems.map((system) => ({
			system,
			width: swatch + f * 0.4 + textWidth(system.label, f)
		}));
		const flow = centeredRows(
			items.map((item) => item.width),
			width - f * 1.2,
			f * 1.4
		);
		const legendHeight = flow.rows * legendLine;
		const height = figure.height + Math.max(0, flow.rows - 1) * legendLine;

		// Measure names under the groups: wrapped on up to 3 lines at `_`, `-` and spaces; where
		// one still does not fit, all of them turned, cut to a length that leaves room for the plot.
		let groupWidth = (width - left - right) / count;
		const wrapped = measures.map((m) => wrapText(m.label, groupWidth * LABEL_SHARE, f));
		const rotated = wrapped.some((lines) => lines === undefined);
		// Turned names keep apart by the group width times the sine of their angle.
		const angle = groupWidth * Math.sin(SLANT) >= f * 1.2 ? SLANT : Math.PI / 2;
		const lineHeight = f * 1.15;
		const longest = (height - top - legendHeight) * 0.3;
		const xLabels = rotated
			? measures.map((m) => [truncate(m.label, longest / Math.sin(angle), f)])
			: (wrapped as string[][]);
		let axisLabels: number;
		if (rotated) {
			const widest = Math.max(...xLabels.map(([label]) => textWidth(label, f)));
			axisLabels = stroke.tick + f * 0.6 + widest * Math.sin(angle) + f * Math.cos(angle);
			// The first name reaches left of its group: move the plot right where it would leave the figure.
			const reach = textWidth(xLabels[0]?.[0] ?? '', f) * Math.cos(angle) - groupWidth / 2;
			if (reach > left - f * 0.3) {
				left = reach + f * 0.3;
				groupWidth = (width - left - right) / count;
			}
		} else {
			axisLabels =
				stroke.tick + f * 0.45 + Math.max(1, ...xLabels.map((l) => l.length)) * lineHeight;
		}
		const bottom = axisLabels + f * 0.7 + legendHeight + f * 0.3;

		const plot = { left, right: width - right, top, bottom: height - bottom };
		const legendTop = plot.bottom + axisLabels + f * 0.7;
		const legend = items.map((item, index) => ({
			...item,
			x: f * 0.6 + flow.positions[index].x,
			y: legendTop + flow.positions[index].row * legendLine + legendLine / 2
		}));
		const share = (value: number) => {
			if (!log) return Math.min(value, max) / max;
			const clamped = Math.min(Math.max(value, log.min), log.max);
			return Math.log10(clamped / log.min) / Math.log10(log.max / log.min);
		};
		const y = (value: number) => plot.bottom - share(value) * (plot.bottom - plot.top);

		const barWidth = Math.min((groupWidth * BAR_SHARE) / perGroup, f * 5);
		const showValues = widestValue <= barWidth + f * 0.15;

		const groups = measures.map((measure, index) => {
			const x = plot.left + index * groupWidth;
			const start = x + (groupWidth - barWidth * perGroup) / 2;
			const bars = systems.flatMap((system, position) => {
				const value = system.entry.scores[measure.key];
				// A log axis has no place for 0 or less.
				return value === undefined || (log && value <= 0)
					? []
					: [{ system, value, x: start + position * barWidth, y: y(value) }];
			});
			return { measure, x, center: x + groupWidth / 2, bars, labels: xLabels[index] };
		});

		return {
			f,
			stroke,
			plot,
			y,
			yTicks: tickValues.map((value, index) => ({
				value,
				label: tickLabels[index],
				y: y(value)
			})),
			legend,
			swatch,
			groupWidth,
			barWidth,
			valueFont,
			showValues,
			lineHeight,
			rotated,
			angleDegrees: (angle * 180) / Math.PI,
			yTitle: (max > 1 ? 'Value' : 'Score') + (log ? ' (log scale)' : ''),
			groups,
			width,
			naturalWidth,
			height
		};
	});

	const best = $derived(
		bestScores(
			measures,
			systems.map((s) => s.entry)
		)
	);
	const dimmed = (slot: number) => hoveredSlot !== undefined && hoveredSlot !== slot;
</script>

<!-- The figure is an image to assistive technology, described by a text summary. -->
<div
	class={['frame', { fixed: !interactive }]}
	role="img"
	aria-label={summary}
	bind:clientWidth={frameWidth}
	style:width={interactive ? `${layout.naturalWidth}px` : undefined}
	style:height={interactive ? `${layout.height}px` : undefined}
>
	{#if figure.width > 0}
		{@const { f, stroke, plot } = layout}
		<svg
			width={layout.width}
			height={layout.height}
			viewBox="0 0 {layout.width} {layout.height}"
			font-family={FIGURE_FONT}
			font-size={f}
			aria-hidden="true"
		>
			<SystemFills {uid} font={f} slots={systems.map((s) => s.slot)} />
			<rect width={layout.width} height={layout.height} fill={PAPER} />

			<!-- Grid lines at the ticks, behind everything. -->
			{#each layout.yTicks as tick (tick.value)}
				{#if tick.y < plot.bottom - 0.5}
					<line
						x1={plot.left}
						x2={plot.right}
						y1={tick.y}
						y2={tick.y}
						stroke={GRID}
						stroke-width={stroke.grid}
					/>
				{/if}
			{/each}

			{#if interactive && hoveredGroup !== undefined}
				{@const group = layout.groups[hoveredGroup]}
				<rect
					x={group.x + 1}
					y={plot.top}
					width={layout.groupWidth - 2}
					height={plot.bottom - plot.top}
					fill={INK}
					fill-opacity="0.05"
				/>
			{/if}

			{#each layout.groups as group (group.measure.key)}
				{#each group.bars as bar (bar.system.entry.id)}
					<rect
						x={bar.x}
						y={bar.y}
						width={layout.barWidth}
						height={Math.max(0, plot.bottom - bar.y)}
						fill={systemFill(uid, bar.system.slot)}
						stroke={INK}
						stroke-width={stroke.outline}
						opacity={dimmed(bar.system.slot) ? 0.25 : 1}
					/>
					{#if layout.showValues}
						<text
							x={bar.x + layout.barWidth / 2}
							y={bar.y - f * 0.3}
							text-anchor="middle"
							font-size={layout.valueFont}
							fill={INK}
							opacity={dimmed(bar.system.slot) ? 0.25 : 1}
						>
							{formatValue(bar.value)}
						</text>
					{/if}
				{/each}
			{/each}

			<!-- Axes: left and bottom only, ticks outward. -->
			<g stroke={INK} stroke-width={stroke.axis} stroke-linecap="square">
				<line x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.bottom} />
				<line x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
				{#each layout.yTicks as tick (tick.value)}
					<line x1={plot.left - stroke.tick} x2={plot.left} y1={tick.y} y2={tick.y} />
				{/each}
				{#each layout.groups as group (group.measure.key)}
					<line
						x1={group.center}
						x2={group.center}
						y1={plot.bottom}
						y2={plot.bottom + stroke.tick}
					/>
				{/each}
			</g>
			<g fill={INK}>
				{#each layout.yTicks as tick (tick.value)}
					<text x={plot.left - stroke.tick - f * 0.35} y={middle(tick.y, f)} text-anchor="end">
						{tick.label}
					</text>
				{/each}
				{#each layout.groups as group (group.measure.key)}
					{#if layout.rotated}
						{@const labelY = plot.bottom + stroke.tick + f * 0.9}
						<text
							x={group.center}
							y={labelY}
							text-anchor="end"
							transform="rotate({-layout.angleDegrees} {group.center} {labelY})"
						>
							{group.labels[0]}
						</text>
					{:else}
						{#each group.labels as line, index (index)}
							<text
								x={group.center}
								y={plot.bottom + stroke.tick + f * 0.3 + f * 0.8 + index * layout.lineHeight}
								text-anchor="middle"
							>
								{line}
							</text>
						{/each}
					{/if}
				{/each}
				<text
					x={f * 0.9}
					y={(plot.top + plot.bottom) / 2}
					text-anchor="middle"
					transform="rotate(-90 {f * 0.9} {(plot.top + plot.bottom) / 2})"
				>
					{layout.yTitle}
				</text>
			</g>

			<!-- Legend -->
			{#each layout.legend as item (item.system.entry.id)}
				<!-- Hover only highlights; the table view has the same values for everyone. -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<g
					opacity={dimmed(item.system.slot) ? 0.35 : 1}
					onpointerenter={interactive ? () => (hoveredSlot = item.system.slot) : undefined}
					onpointerleave={interactive ? () => (hoveredSlot = undefined) : undefined}
				>
					<rect
						x={item.x}
						y={item.y - layout.swatch / 2}
						width={layout.swatch}
						height={layout.swatch}
						fill={systemFill(uid, item.system.slot)}
						stroke={INK}
						stroke-width={stroke.outline}
					/>
					<text x={item.x + layout.swatch + f * 0.4} y={middle(item.y, f)} fill={INK}>
						{item.system.label}
					</text>
					{#if interactive}
						<rect
							x={item.x}
							y={item.y - f * 0.7}
							width={item.width}
							height={f * 1.4}
							fill="transparent"
						/>
					{/if}
				</g>
			{/each}

			<!-- Hover targets: one per measure, over the full height of the plot. -->
			{#if interactive}
				{#each layout.groups as group, index (group.measure.key)}
					<!-- Hover only highlights; the table view has the same values for everyone. -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<rect
						class="target"
						x={group.x}
						y={plot.top}
						width={layout.groupWidth}
						height={plot.bottom - plot.top + stroke.tick + f * 2}
						fill="transparent"
						onpointerenter={() => (hoveredGroup = index)}
						onpointerleave={() => (hoveredGroup = undefined)}
					/>
				{/each}
			{/if}
		</svg>

		{#if interactive && hoveredGroup !== undefined}
			{@const group = layout.groups[hoveredGroup]}
			{@const top = Math.min(...group.bars.map((bar) => bar.y), plot.bottom)}
			<ChartTooltip
				x={group.center + (layout.barWidth * systems.length) / 2}
				y={Math.max(plot.top + 24, top)}
				{frameWidth}
			>
				<div class="title">{group.measure.label}</div>
				{#each systems as system (system.entry.id)}
					{@const score = system.entry.scores[group.measure.key]}
					<div class="row">
						<span class="swatch" style:background={systemColor(system.slot)}></span>
						<span class="name">{system.label}</span>
						<span
							class={[
								'value',
								{ best: score !== undefined && score === best.get(group.measure.key) }
							]}
						>
							{formatScore(score)}
						</span>
					</div>
				{/each}
			</ChartTooltip>
		{/if}
	{/if}
</div>

<style>
	/* On screen, the frame asks for the chart's natural width and shrinks with narrower windows. */
	.frame {
		position: relative;
		max-width: 100%;
	}

	.frame.fixed {
		width: max-content;
	}

	svg {
		display: block;
		overflow: visible;
	}

	.target {
		cursor: crosshair;
	}

	.title {
		margin-bottom: 0.25rem;
		font-weight: 700;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}

	.swatch {
		width: 0.625rem;
		height: 0.625rem;
		border: 1px solid #000;
	}

	.name {
		flex: 1;
		margin-right: 0.75rem;
	}

	.value {
		font-variant-numeric: tabular-nums;
	}

	.best {
		font-weight: 700;
	}
</style>
