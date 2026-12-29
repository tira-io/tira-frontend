<!--
	@component
	Precision against recall as a figure for a paper: the compared systems as colored markers of
	distinct shape with their names, all other systems of the dataset as hollow gray circles, and
	dashed curves of equal F1 behind them. On screen, hovering a point shows its scores and drops
	guides to the axes. The axes reach just past the data, or with `range="full"` always to 1, which
	keeps figures of different datasets comparable. Pass `size` to draw it at a print size without the interactive layer.
-->
<script lang="ts">
	import {
		axisMax,
		isoF1Curve,
		isoF1Levels,
		OTHER_COLOR,
		systemColor,
		systemMarker,
		type ComparedSystem,
		type OtherSystem,
		type PrecisionRecallRange
	} from '#lib/leaderboard/compare.ts';
	import { f1, formatScore, type PrecisionRecallPair } from '#lib/leaderboard/leaderboard.ts';
	import ChartTooltip from '../charts/ChartTooltip.svelte';
	import {
		annotationSize,
		centeredRows,
		FIGURE_FONT,
		INK,
		INK_MUTED,
		markerPath,
		middle,
		NARROW_FRAME_PX,
		PAPER,
		screenFont,
		strokes,
		textWidth,
		ticks,
		type FigureSize
	} from '../charts/figure.ts';

	let {
		pair,
		systems,
		others,
		range = 'fit',
		size
	}: {
		pair: PrecisionRecallPair;
		systems: readonly ComparedSystem[];
		/** The other runs on the dataset, for context. */
		others: readonly OtherSystem[];
		range?: PrecisionRecallRange;
		/**
		 * A fixed print size; without it, the chart fills its frame and is interactive. The figure
		 * grows by a line for each legend row after the first.
		 */
		size?: FigureSize;
	} = $props();

	type Point = { id: string; label: string; recall: number; precision: number; slot?: number };

	let frameWidth = $state(0);
	let hovered: Point | undefined = $state();
	let hoveredSlot: number | undefined = $state();

	const interactive = $derived(!size);
	const figure: FigureSize = $derived(
		size ?? {
			width: frameWidth,
			height: frameWidth < NARROW_FRAME_PX ? 340 : 420,
			font: screenFont(frameWidth)
		}
	);

	const pointOf = ({ entry, label }: OtherSystem, slot?: number): Point | undefined => {
		const recall = entry.scores[pair.recall.key];
		const precision = entry.scores[pair.precision.key];
		return recall === undefined || precision === undefined
			? undefined
			: { id: entry.id, label, recall, precision, slot };
	};
	const isPoint = (point: Point | undefined): point is Point => point !== undefined;

	const selected = $derived(systems.map((system) => pointOf(system, system.slot)).filter(isPoint));
	const background = $derived(others.map((system) => pointOf(system)).filter(isPoint));

	const summary = $derived(
		`Scatter plot of ${pair.precision.label} against ${pair.recall.label}: ` +
			systems
				.map(({ entry, label }) => {
					const point = pointOf({ entry, label });
					return point
						? `${label} at recall ${formatScore(point.recall)}, precision ${formatScore(point.precision)}`
						: `${label} without scores`;
				})
				.join('; ') +
			`; ${others.length} other systems in gray.`
	);

	const layout = $derived.by(() => {
		const { font: f } = figure;
		let width = figure.width;
		const stroke = strokes(f);
		const all = [...selected, ...background];
		// Precision and recall do not exceed 1, but a misnamed measure might: never cut points off.
		const fit = (values: number[]) =>
			range === 'full' ? Math.max(1, axisMax(values)) : axisMax(values);
		const maxX = fit(all.map((p) => p.recall));
		const maxY = fit(all.map((p) => p.precision));
		const xTicks = ticks(maxX, 5);
		const yTicks = ticks(maxY, 5);
		const yLabels = yTicks.values.map((v) => v.toFixed(yTicks.decimals));
		const yLabelWidth = Math.max(...yLabels.map((label) => textWidth(label, f)));

		const marker = f * 0.42;
		const legendLine = f * 1.5;
		const legendItems = [
			...selected.map((point) => ({ point, other: false, label: point.label })),
			...(background.length > 0 ? [{ point: undefined, other: true, label: 'Other systems' }] : [])
		].map((item) => ({ ...item, width: marker * 2 + f * 0.45 + textWidth(item.label, f) }));

		let left = f * 1.1 + f * 0.6 + yLabelWidth + f * 0.35 + stroke.tick;
		const annotationFont = annotationSize(f);
		// The F1 labels go right of the plot, where the curves end.
		const rightMargin = f * 0.4 + textWidth('F1 = 0.9', annotationFont) + f * 0.4;
		let right = width - rightMargin;
		const axisLabels = stroke.tick + f * 0.3 + f * 1.0 + f * 0.55 + f * 1.0;
		const top = f * 0.8;
		// Further legend rows make the figure taller, so the plot keeps its height.
		const bottom = figure.height - (axisLabels + f * 0.7 + legendLine + f * 0.3);

		// A plot much wider than tall reads badly: keep it at most 1.6 times as wide. On screen the
		// figure ends after it, so it sits on the left; at a print size it is centered instead.
		const widest = (bottom - top) * 1.6;
		const naturalWidth = Math.ceil(left + widest + rightMargin);
		if (right - left > widest) {
			if (interactive) {
				right = left + widest;
				width = naturalWidth;
			} else {
				const shift = (right - left - widest) / 2;
				left += shift;
				right -= shift;
			}
		}
		// The legend goes under the axis title, in centered rows across the figure.
		const flow = centeredRows(
			legendItems.map((item) => item.width),
			width - f * 1.2,
			f * 1.4
		);
		const height = figure.height + Math.max(0, flow.rows - 1) * legendLine;
		const plot = { left, right, top, bottom };
		const x = (value: number) => plot.left + (value / maxX) * (plot.right - plot.left);
		const y = (value: number) => plot.bottom - (value / maxY) * (plot.bottom - plot.top);

		const legendTop = plot.bottom + axisLabels + f * 0.7;
		const legend = legendItems.map((item, index) => ({
			...item,
			x: f * 0.6 + flow.positions[index].x,
			y: legendTop + flow.positions[index].row * legendLine + legendLine / 2
		}));

		const curves = isoF1Levels(maxX, maxY).map((level) => {
			const points = isoF1Curve(level, maxX, maxY).map((p) => ({ x: x(p.x), y: y(p.y) }));
			const end = points[points.length - 1];
			return {
				level,
				d: points.map((p, index) => `${index === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(''),
				label: { x: plot.right + f * 0.4, y: middle(end.y, annotationFont) }
			};
		});

		// Names next to the compared points: right of them, else left, above or below, wherever
		// they overlap no other name or marker. A name with no free place is left out; the legend
		// still tells its marker.
		type Box = { left: number; right: number; top: number; bottom: number };
		const overlaps = (a: Box, b: Box) =>
			a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
		const markers: Box[] = selected.map((point) => {
			const px = x(point.recall);
			const py = y(point.precision);
			return { left: px - marker, right: px + marker, top: py - marker, bottom: py + marker };
		});
		const placed: Box[] = [];
		const names = selected.flatMap((point, index) => {
			const px = x(point.recall);
			const py = y(point.precision);
			const width = textWidth(point.label, annotationFont, 700);
			const gap = marker + f * 0.35;
			const lift = annotationFont * 1.1;
			const candidates = [
				{ dx: gap, dy: 0, anchor: 'start' },
				{ dx: -gap, dy: 0, anchor: 'end' },
				{ dx: gap * 0.6, dy: -lift, anchor: 'start' },
				{ dx: gap * 0.6, dy: lift, anchor: 'start' },
				{ dx: -gap * 0.6, dy: -lift, anchor: 'end' },
				{ dx: -gap * 0.6, dy: lift, anchor: 'end' }
			] as const;
			for (const { dx, dy, anchor } of candidates) {
				const left = anchor === 'start' ? px + dx : px + dx - width;
				const box = {
					left,
					right: left + width,
					top: py + dy - annotationFont * 0.55,
					bottom: py + dy + annotationFont * 0.55
				};
				const inside = box.left >= plot.left && box.right <= plot.right + f * 0.5 && box.top >= 0;
				const free =
					!placed.some((other) => overlaps(box, other)) &&
					!markers.some((other, at) => at !== index && overlaps(box, other));
				if (!inside || !free) continue;
				placed.push(box);
				return [{ point, x: px + dx, y: middle(py + dy, annotationFont), anchor }];
			}
			return [];
		});

		return {
			f,
			stroke,
			width,
			naturalWidth,
			height,
			plot,
			x,
			y,
			// The baseline of the rotated title, left of the tick labels.
			yTitleX: plot.left - stroke.tick - f * 0.35 - yLabelWidth - f * 0.5,
			marker,
			annotationFont,
			legend,
			curves,
			names,
			xTicks: xTicks.values.map((value) => ({
				value,
				label: value.toFixed(xTicks.decimals),
				x: x(value)
			})),
			yTicks: yTicks.values.map((value, index) => ({ value, label: yLabels[index], y: y(value) }))
		};
	});

	const dimmed = (slot: number) => hoveredSlot !== undefined && hoveredSlot !== slot;

	/** The point nearest to the pointer, if it is close enough. */
	function track(event: PointerEvent) {
		const box = (event.currentTarget as SVGElement).ownerSVGElement?.getBoundingClientRect();
		if (!box) return;
		const px = event.clientX - box.left;
		const py = event.clientY - box.top;
		let nearest: Point | undefined;
		let distance = (layout.f * 1.6) ** 2;
		// Compared systems are on top, so they win ties.
		for (const point of [...selected, ...background]) {
			const d = (layout.x(point.recall) - px) ** 2 + (layout.y(point.precision) - py) ** 2;
			if (d < distance) {
				distance = d;
				nearest = point;
			}
		}
		hovered = nearest;
	}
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
		{@const { f, stroke, plot, marker } = layout}
		<svg
			width={layout.width}
			height={layout.height}
			viewBox="0 0 {layout.width} {layout.height}"
			font-family={FIGURE_FONT}
			font-size={f}
			aria-hidden="true"
		>
			<rect width={layout.width} height={layout.height} fill={PAPER} />

			<!-- Curves of equal F1: a reading aid behind the data. -->
			<g fill="none" stroke={OTHER_COLOR} stroke-width={stroke.grid * 1.2}>
				{#each layout.curves as curve (curve.level)}
					<path d={curve.d} stroke-dasharray="{f * 0.35} {f * 0.3}" />
				{/each}
			</g>
			<g fill={INK_MUTED} font-size={layout.annotationFont}>
				{#each layout.curves as curve (curve.level)}
					<text x={curve.label.x} y={curve.label.y}>F1 = {curve.level.toFixed(1)}</text>
				{/each}
			</g>

			{#if interactive && hovered}
				{@const hx = layout.x(hovered.recall)}
				{@const hy = layout.y(hovered.precision)}
				<g stroke={INK} stroke-opacity="0.5" stroke-width={stroke.outline} stroke-dasharray="3 3">
					<line x1={plot.left} x2={hx} y1={hy} y2={hy} />
					<line x1={hx} x2={hx} y1={hy} y2={plot.bottom} />
				</g>
			{/if}

			<!-- Other systems: hollow, recessive. -->
			<g fill={PAPER} stroke={OTHER_COLOR} stroke-width={stroke.axis * 0.8}>
				{#each background as point (point.id)}
					<path
						d={markerPath('circle', layout.x(point.recall), layout.y(point.precision), f * 0.27)}
					/>
				{/each}
			</g>

			<!-- Compared systems: color and shape, outlined in ink. -->
			{#each selected as point (point.id)}
				{@const slot = point.slot ?? 0}
				<path
					d={markerPath(
						systemMarker(slot),
						layout.x(point.recall),
						layout.y(point.precision),
						hovered?.id === point.id ? marker * 1.3 : marker
					)}
					fill={systemColor(slot)}
					stroke={INK}
					stroke-width={stroke.outline * 1.2}
					opacity={dimmed(slot) ? 0.3 : 1}
				/>
			{/each}
			{#each layout.names as name (name.point.id)}
				{@const faded = dimmed(name.point.slot ?? 0)}
				<g
					font-size={layout.annotationFont}
					font-weight="700"
					text-anchor={name.anchor}
					opacity={faded ? 0.3 : 1}
				>
					<!-- A white halo keeps the name readable over curves and points. -->
					<text
						x={name.x}
						y={name.y}
						fill={PAPER}
						stroke={PAPER}
						stroke-width={f * 0.3}
						stroke-linejoin="round"
					>
						{name.point.label}
					</text>
					<text x={name.x} y={name.y} fill={INK}>{name.point.label}</text>
				</g>
			{/each}

			{#if interactive && hovered && hovered.slot === undefined}
				<path
					d={markerPath('circle', layout.x(hovered.recall), layout.y(hovered.precision), f * 0.36)}
					fill={OTHER_COLOR}
					stroke={INK}
					stroke-width={stroke.outline}
				/>
			{/if}

			<!-- Axes: left and bottom only, ticks outward. -->
			<g stroke={INK} stroke-width={stroke.axis} stroke-linecap="square">
				<line x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.bottom} />
				<line x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
				{#each layout.yTicks as tick (tick.value)}
					<line x1={plot.left - stroke.tick} x2={plot.left} y1={tick.y} y2={tick.y} />
				{/each}
				{#each layout.xTicks as tick (tick.value)}
					<line x1={tick.x} x2={tick.x} y1={plot.bottom} y2={plot.bottom + stroke.tick} />
				{/each}
			</g>
			<g fill={INK}>
				{#each layout.yTicks as tick (tick.value)}
					<text x={plot.left - stroke.tick - f * 0.35} y={middle(tick.y, f)} text-anchor="end">
						{tick.label}
					</text>
				{/each}
				{#each layout.xTicks as tick (tick.value)}
					<text x={tick.x} y={plot.bottom + stroke.tick + f * 0.3 + f * 0.8} text-anchor="middle">
						{tick.label}
					</text>
				{/each}
				<text
					x={(plot.left + plot.right) / 2}
					y={plot.bottom + stroke.tick + f * 0.3 + f * 1.0 + f * 0.55 + f * 0.8}
					text-anchor="middle"
				>
					{pair.recall.label}
				</text>
				<text
					x={layout.yTitleX}
					y={(plot.top + plot.bottom) / 2}
					text-anchor="middle"
					transform="rotate(-90 {layout.yTitleX} {(plot.top + plot.bottom) / 2})"
				>
					{pair.precision.label}
				</text>
			</g>

			<!-- Legend -->
			{#each layout.legend as item (item.label)}
				{@const slot = item.point?.slot}
				<!-- Hover only highlights; the table view has the same values for everyone. -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<g
					opacity={slot !== undefined && dimmed(slot) ? 0.35 : 1}
					onpointerenter={interactive && slot !== undefined
						? () => (hoveredSlot = slot)
						: undefined}
					onpointerleave={interactive ? () => (hoveredSlot = undefined) : undefined}
				>
					{#if slot !== undefined}
						<path
							d={markerPath(systemMarker(slot), item.x + marker, item.y, marker)}
							fill={systemColor(slot)}
							stroke={INK}
							stroke-width={stroke.outline * 1.2}
						/>
					{:else}
						<path
							d={markerPath('circle', item.x + marker, item.y, f * 0.27)}
							fill={PAPER}
							stroke={OTHER_COLOR}
							stroke-width={stroke.axis * 0.8}
						/>
					{/if}
					<text x={item.x + marker * 2 + f * 0.45} y={middle(item.y, f)} fill={INK}>
						{item.label}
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

			{#if interactive}
				<!-- Hover only highlights; the table view has the same values for everyone. -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<rect
					class="target"
					x={plot.left - f}
					y={plot.top - f}
					width={plot.right - plot.left + 2 * f}
					height={plot.bottom - plot.top + 2 * f}
					fill="transparent"
					onpointermove={track}
					onpointerleave={() => (hovered = undefined)}
				/>
			{/if}
		</svg>

		{#if interactive && hovered}
			<ChartTooltip x={layout.x(hovered.recall)} y={layout.y(hovered.precision)} {frameWidth}>
				<div class="title">
					{#if hovered.slot !== undefined}
						<span class="swatch" style:background={systemColor(hovered.slot)}></span>
					{/if}
					{hovered.label}
				</div>
				<dl>
					<dt>{pair.recall.label}</dt>
					<dd>{formatScore(hovered.recall)}</dd>
					<dt>{pair.precision.label}</dt>
					<dd>{formatScore(hovered.precision)}</dd>
					<dt>F1</dt>
					<dd>{formatScore(f1(hovered.precision, hovered.recall))}</dd>
				</dl>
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
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-bottom: 0.25rem;
		font-weight: 700;
	}

	.swatch {
		width: 0.625rem;
		height: 0.625rem;
		border: 1px solid #000;
	}

	dl {
		display: grid;
		grid-template-columns: auto auto;
		gap: 0 1rem;
		margin: 0;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
</style>
