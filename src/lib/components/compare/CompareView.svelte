<!--
	@component
	Compares any number of systems of a leaderboard: all measures as grouped bars, or precision against
	recall with curves of equal F1. The bar chart shows the chosen measures on a linear or log scale;
	the precision-recall axes reach past the data or to 1. The systems are in the URL (`?systems=`), so a comparison can be
	shared; without them, the two best systems are compared.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { SvelteSet } from 'svelte/reactivity';
	import DownloadMenu from '#lib/components/charts/DownloadMenu.svelte';
	import {
		download,
		fileName,
		renderOffscreen,
		serializeSvg,
		toCsv,
		toPdf,
		toPng,
		type ExportFormat
	} from '#lib/components/charts/export.ts';
	import { printFigure, type PrintSize } from '#lib/components/charts/figure.ts';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import SegmentedControl from '#lib/components/form/SegmentedControl.svelte';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { barChart, list, scatterPlot, tableView } from '#lib/components/icons/icons.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { combineStreamed, type Leaderboard } from '#lib/data/index.ts';
	import {
		assignSlots,
		defaultSystems,
		metricsRows,
		precisionRecallRows,
		systemColor,
		type ComparedSystem,
		type MetricsScale,
		type OtherSystem,
		type PrecisionRecallRange
	} from '#lib/leaderboard/compare.ts';
	import {
		bestScores,
		formatScore,
		parseSystems,
		precisionRecallPairs,
		systemLabels,
		type PrecisionRecallPair
	} from '#lib/leaderboard/leaderboard.ts';
	import type { LeaderboardContent, LeaderboardData } from '#lib/leaderboard/load.ts';
	import { withQuery } from '#lib/paths.ts';
	import ColumnPicker from '../leaderboard/ColumnPicker.svelte';
	import DatasetSelect from '../leaderboard/DatasetSelect.svelte';
	import MetricsChart from './MetricsChart.svelte';
	import PrecisionRecallChart from './PrecisionRecallChart.svelte';
	import SystemsSelect from './SystemsSelect.svelte';

	type ShownChart =
		| {
				kind: 'metrics';
				measures: Leaderboard['measures'];
				systems: ComparedSystem[];
				scale: MetricsScale;
		  }
		| {
				kind: 'precision-recall';
				pair: PrecisionRecallPair;
				systems: ComparedSystem[];
				others: OtherSystem[];
				range: PrecisionRecallRange;
		  };

	const CHART_KINDS = [
		{ value: 'metrics', label: 'Metrics', icon: barChart },
		{ value: 'precision-recall', label: 'Precision vs recall', icon: scatterPlot }
	] as const;

	const SCALES = [
		{ value: 'linear', label: 'Linear' },
		{ value: 'log', label: 'Log' }
	] as const;

	const RANGES = [
		{ value: 'fit', label: 'Fit to data' },
		{ value: 'full', label: '0 to 1' }
	] as const;

	/** Height to width of exported figures, per chart and column width. */
	const ASPECT = {
		metrics: { single: 0.75, double: 0.5 },
		'precision-recall': { single: 0.95, double: 0.62 }
	} as const;

	let { data }: { data: LeaderboardData } = $props();

	let systems: string[] = $state.raw([]);
	let slots = $state.raw(new Map<string, number>());
	/** The dataset whose systems are shown; the URL is read once per dataset. */
	let initializedFor: string | undefined = $state();
	let chartKind: ShownChart['kind'] = $state('metrics');
	let family: string | undefined = $state();
	let showTable = $state(false);
	let printSize: PrintSize = $state('single');
	/** Keys of the measures left out of the bar chart. */
	const hiddenMeasures = new SvelteSet<string>();
	let scale: MetricsScale = $state('linear');
	let range: PrecisionRecallRange = $state('fit');

	const content = $derived(combineStreamed<LeaderboardContent>(data));
	const taskId = $derived(page.params.id ?? '');
	const tableId = $props.id();

	/** Sets the compared systems, keeps their colors and writes them to the URL. */
	function setSystems(ids: readonly string[]) {
		slots = assignSlots(slots, ids);
		systems = ids.filter((id) => slots.has(id));
		const { systems: previous, ...rest } = Object.fromEntries(page.url.searchParams);
		const value = systems.join(',');
		if ((previous ?? '') === value) return;
		const query = value ? { ...rest, systems: value } : rest;
		const path = resolve('/tasks/[id]/compare/[[dataset]]', {
			id: taskId,
			dataset: page.params.dataset
		});
		// A shallow navigation: only the URL changes, nothing is loaded again.
		void goto(withQuery(path, query), { shallow: true, replace: true, state: page.state });
	}

	function selectDataset(datasetId: string) {
		void goto(resolve('/tasks/[id]/compare/[[dataset]]', { id: taskId, dataset: datasetId }), {
			reset: false
		});
	}

	/** The name of a precision-recall family in the controls, e.g. `Micro`; `Plain` for no prefix. */
	function familyLabel(family: string): string {
		return family ? family[0].toUpperCase() + family.slice(1) : 'Plain';
	}

	function compared(leaderboard: Leaderboard): ComparedSystem[] {
		const labels = systemLabels(leaderboard.entries);
		return systems.flatMap((id) => {
			const entry = leaderboard.entries.find((candidate) => candidate.id === id);
			const slot = slots.get(id);
			return entry && slot !== undefined ? [{ entry, label: labels.get(id) ?? id, slot }] : [];
		});
	}

	/** Saves the shown chart: its data as CSV, or the figure drawn again at a print size. */
	async function exportChart(
		chart: ShownChart,
		datasetId: string | undefined,
		format: ExportFormat,
		size: PrintSize
	) {
		const name = fileName(
			[
				taskId,
				datasetId,
				chart.kind === 'metrics' ? 'metrics' : ['precision-recall', chart.pair.family].join(' ')
			],
			format
		);
		if (format === 'csv') {
			const rows =
				chart.kind === 'metrics'
					? metricsRows(chart.measures, chart.systems)
					: precisionRecallRows(chart.pair, chart.systems, chart.others);
			// The byte order mark makes spreadsheet programs read the names as UTF-8.
			download(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), name);
			return;
		}
		const figure = printFigure(size, ASPECT[chart.kind][size]);
		const { svg, destroy } =
			chart.kind === 'metrics'
				? renderOffscreen(MetricsChart, {
						measures: chart.measures,
						systems: chart.systems,
						scale: chart.scale,
						size: figure
					})
				: renderOffscreen(PrecisionRecallChart, {
						pair: chart.pair,
						systems: chart.systems,
						others: chart.others,
						range: chart.range,
						size: figure
					});
		// The chart grows taller than asked for when its legend needs several rows.
		const height = svg.height.baseVal.value;
		try {
			const blob =
				format === 'svg'
					? new Blob([serializeSvg(svg, figure.width, height)], { type: 'image/svg+xml' })
					: format === 'png'
						? await toPng(svg, figure.width, height)
						: await toPdf(svg, figure.width, height);
			download(blob, name);
		} finally {
			destroy();
		}
	}

	// Choose the systems when a leaderboard arrives: from the URL, or the best two. Runs in the
	// browser only, so prerendered pages do not depend on the query string.
	$effect(() => {
		Promise.resolve(content).then(
			({ datasetId, leaderboard }) => {
				if (!leaderboard || initializedFor === datasetId) return;
				const ids = new Set(leaderboard.entries.map((entry) => entry.id));
				const fromUrl = parseSystems(page.url.searchParams.get('systems')).filter((id) =>
					ids.has(id)
				);
				slots = new Map();
				setSystems(
					fromUrl.length > 0
						? fromUrl
						: defaultSystems(
								leaderboard.entries,
								leaderboard.measures,
								leaderboard.defaultSort?.measure
							)
				);
				initializedFor = datasetId;
			},
			// The `{:catch}` below shows the failure.
			() => {}
		);
	});
</script>

{#await content}
	{@render view()}
{:then current}
	{@render view(current)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The comparison, or its loading state without `current`. -->
{#snippet view(current?: LeaderboardContent)}
	{@const leaderboard = current?.leaderboard}
	{@const ready = leaderboard && initializedFor === current?.datasetId}
	{@const shown = leaderboard && ready ? compared(leaderboard) : []}
	{@const labels = leaderboard ? systemLabels(leaderboard.entries) : new Map<string, string>()}
	{@const pairs = leaderboard ? precisionRecallPairs(leaderboard.measures) : []}
	{@const pair = pairs.find((p) => p.family === family) ?? pairs[0]}
	{@const kind = pair ? chartKind : 'metrics'}

	<div class="toolbar">
		<DatasetSelect
			datasets={current?.datasets}
			value={current?.datasetId}
			onselect={selectDataset}
		/>
		{#if leaderboard && ready}
			<SystemsSelect
				options={leaderboard.entries.map((entry) => {
					const slot = slots.get(entry.id);
					return {
						id: entry.id,
						label: labels.get(entry.id) ?? entry.team.name,
						detail: `Run ${entry.runId}`,
						color: slot === undefined ? undefined : systemColor(slot)
					};
				})}
				selected={systems}
				onchange={setSystems}
			/>
		{/if}
	</div>

	<section
		class={['card', { fit: ready && shown.length > 0 }]}
		aria-label="Comparison"
		aria-busy={!ready}
	>
		{#if !leaderboard || !ready}
			<p class="sr-only" role="status">Loading the comparison…</p>
			<div class="placeholder" aria-hidden="true">
				<Skeleton block width="100%" height="20rem" />
			</div>
		{:else if leaderboard.entries.length === 0}
			<p class="message">No runs on this dataset yet.</p>
		{:else if shown.length === 0}
			<p class="message">Choose runs under “Displayed runs” to compare them.</p>
		{:else}
			{@const chart: ShownChart =
				kind === 'precision-recall' && pair
					? {
							kind,
							pair,
							systems: shown,
							others: leaderboard.entries
								.filter((entry) => !systems.includes(entry.id))
								.map((entry) => ({ entry, label: labels.get(entry.id) ?? entry.team.name })),
							range
						}
					: {
							kind: 'metrics',
							measures: leaderboard.measures.filter((m) => !hiddenMeasures.has(m.key)),
							systems: shown,
							scale
						}}
			{@const empty = chart.kind === 'metrics' && chart.measures.length === 0}
			<div class="controls">
				{#if pair}
					<SegmentedControl label="Chart" options={CHART_KINDS} bind:value={chartKind} />
					{#if kind === 'precision-recall' && pairs.length > 1}
						<SegmentedControl
							label="Measures"
							options={pairs.map(({ family }) => ({ value: family, label: familyLabel(family) }))}
							bind:value={() => pair.family, (chosen) => (family = chosen)}
						/>
					{/if}
				{/if}
				{#if chart.kind === 'metrics'}
					<ColumnPicker
						label="Metrics"
						legend="Show metrics"
						icon={list}
						align="start"
						columns={leaderboard.measures.map((m) => ({ id: m.key, label: m.label }))}
						hidden={hiddenMeasures}
						bulk={{ show: 'Show all metrics', hide: 'Remove all metrics' }}
					/>
					<SegmentedControl label="Scale" options={SCALES} bind:value={scale} />
				{:else}
					<SegmentedControl label="Axes" options={RANGES} bind:value={range} />
				{/if}
				<div class="actions">
					{#if !empty}
						<DownloadMenu
							bind:printSize
							onexport={(format, size) => exportChart(chart, current?.datasetId, format, size)}
						/>
					{/if}
					<button
						type="button"
						class="table-toggle"
						aria-expanded={showTable}
						aria-controls={tableId}
						onclick={() => (showTable = !showTable)}
					>
						<Icon path={tableView} size={18} />
						{showTable ? 'Hide table' : 'Show table'}
					</button>
				</div>
			</div>

			{#if chart.kind === 'precision-recall'}
				<PrecisionRecallChart
					pair={chart.pair}
					systems={chart.systems}
					others={chart.others}
					range={chart.range}
				/>
			{:else if empty}
				<p class="message">Choose measures under “Metrics” to draw them.</p>
			{:else}
				<MetricsChart measures={chart.measures} systems={chart.systems} scale={chart.scale} />
			{/if}

			{#if showTable}
				{@const best = bestScores(
					leaderboard.measures,
					shown.map((s) => s.entry)
				)}
				<div class="table-wrap">
					<table id={tableId}>
						<caption class="sr-only">Scores of the compared systems</caption>
						<thead>
							<tr>
								<th scope="col">System</th>
								{#each leaderboard.measures as measure (measure.key)}
									<th scope="col" class="number">{measure.label}</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each shown as system (system.entry.id)}
								<tr>
									<th scope="row">
										<span class="dot" style:background={systemColor(system.slot)}></span>
										{system.label}
									</th>
									{#each leaderboard.measures as measure (measure.key)}
										{@const score = system.entry.scores[measure.key]}
										<td
											class={[
												'number',
												{ best: score !== undefined && score === best.get(measure.key) }
											]}
										>
											{formatScore(score)}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		{/if}
	</section>
{/snippet}

<style>
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		max-width: var(--content-max-width);
		margin-bottom: 1rem;
	}

	.dot {
		display: inline-block;
		flex: none;
		width: 0.625rem;
		height: 0.625rem;
		border-radius: 50%;
	}

	.card {
		max-width: var(--content-max-width);
		margin-bottom: 1.5rem;
		padding: 1rem 1.25rem 1.25rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	/* Both charts have a natural width, so the card wraps them instead of filling the page. */
	.card.fit {
		box-sizing: border-box;
		width: fit-content;
		max-width: min(100%, var(--content-max-width));
	}

	.placeholder {
		height: 22rem;
	}

	.message {
		margin: 2rem 0;
		color: var(--color-text-muted);
		text-align: center;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}

	.actions {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		margin-left: auto;
	}

	.table-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.375rem 0.625rem;
		border: 0;
		border-radius: 1rem;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.table-toggle:hover {
		background: var(--color-primary-container);
	}

	.table-wrap {
		margin-top: 1rem;
		overflow-x: auto;
	}

	table {
		border-collapse: collapse;
		font-size: 0.8125rem;
	}

	th,
	td {
		padding: 0.25rem 1rem 0.25rem 0;
		border-bottom: 1px solid var(--color-surface-mid);
		text-align: start;
		white-space: nowrap;
	}

	thead th {
		color: var(--color-text-muted);
		font-weight: 600;
	}

	tbody th {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}

	.number {
		font-variant-numeric: tabular-nums;
		text-align: end;
	}

	.best {
		color: var(--color-primary);
		font-weight: 700;
	}

	@media (width < 760px) {
		.card {
			padding: 0.75rem;
		}

		.actions {
			margin-left: 0;
		}
	}
</style>
