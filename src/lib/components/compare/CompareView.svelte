<!--
	@component
	Compares any number of systems of a leaderboard: all measures as grouped bars, or precision against
	recall with curves of equal F1. The systems are in the URL (`?systems=`), so a comparison can be
	shared; without them, the two best systems are compared.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { barChart, close, scatterPlot, tableView } from '#lib/components/icons/icons.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import {
		combineStreamed,
		type TaskDataset,
		type Leaderboard,
		type LeaderboardEntry,
		type Streamed
	} from '#lib/data/index.ts';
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
	import { PRINT_SIZES, type PrintSize } from '#lib/components/charts/figure.ts';
	import {
		assignSlots,
		defaultSystems,
		metricsRows,
		precisionRecallRows,
		systemColor,
		type ComparedSystem,
		type OtherSystem
	} from '#lib/leaderboard/compare.ts';
	import {
		bestCounts,
		bestScores,
		formatScore,
		parseSystems,
		precisionRecallPairs,
		systemLabels,
		type PrecisionRecallPair
	} from '#lib/leaderboard/leaderboard.ts';
	import { withQuery } from '#lib/paths.ts';
	import DatasetSelect from '../leaderboard/DatasetSelect.svelte';
	import MetricsChart from './MetricsChart.svelte';
	import PrecisionRecallChart from './PrecisionRecallChart.svelte';
	import SystemPicker from './SystemPicker.svelte';

	let {
		data
	}: {
		data: {
			datasets: Streamed<TaskDataset[]>;
			datasetId: Streamed<string | undefined>;
			leaderboard: Streamed<Leaderboard | undefined>;
		};
	} = $props();

	type Content = {
		datasets: TaskDataset[];
		datasetId: string | undefined;
		leaderboard: Leaderboard | undefined;
	};

	const content = $derived(combineStreamed<Content>(data));
	const taskId = $derived(page.params.id ?? '');
	const tableId = $props.id();

	let systems: string[] = $state([]);
	let slots = $state(new Map<string, number>());
	/** The dataset whose systems are shown; the URL is read once per dataset. */
	let initializedFor: string | undefined = $state();
	let chartKind: 'metrics' | 'precision-recall' = $state('metrics');
	let family: string | undefined = $state();
	let showTable = $state(false);
	let printSize: PrintSize = $state('single');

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

	// Choose the systems when a leaderboard arrives: from the URL, or the best two. Runs in the
	// browser only, so prerendered pages do not depend on the query string.
	$effect(() => {
		const current = content;
		Promise.resolve(current).then(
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
			() => {}
		);
	});

	function selectDataset(datasetId: string) {
		void goto(resolve('/tasks/[id]/compare/[[dataset]]', { id: taskId, dataset: datasetId }), {
			reset: false
		});
	}

	function compared(leaderboard: Leaderboard): ComparedSystem[] {
		const labels = systemLabels(leaderboard.entries);
		return systems.flatMap((id) => {
			const entry = leaderboard.entries.find((candidate) => candidate.id === id);
			const slot = slots.get(id);
			return entry && slot !== undefined ? [{ entry, label: labels.get(id) ?? id, slot }] : [];
		});
	}

	type ShownChart =
		| { kind: 'metrics'; measures: Leaderboard['measures']; systems: ComparedSystem[] }
		| {
				kind: 'precision-recall';
				pair: PrecisionRecallPair;
				systems: ComparedSystem[];
				others: OtherSystem[];
		  };

	/** Height to width of exported figures, per chart and column width. */
	const ASPECT = {
		metrics: { single: 0.75, double: 0.5 },
		'precision-recall': { single: 0.95, double: 0.62 }
	} as const;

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
		const print = PRINT_SIZES[size];
		const figure = {
			width: print.width,
			height: Math.round(print.width * ASPECT[chart.kind][size]),
			font: print.font
		};
		const { svg, destroy } =
			chart.kind === 'metrics'
				? renderOffscreen(MetricsChart, {
						measures: chart.measures,
						systems: chart.systems,
						size: figure
					})
				: renderOffscreen(PrecisionRecallChart, {
						pair: chart.pair,
						systems: chart.systems,
						others: chart.others,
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
</script>

{#await content}
	{@render view()}
{:then current}
	{@render view(current)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The comparison, or its loading state without `current`. -->
{#snippet view(current?: Content)}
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
		<ul class="chips" aria-label="Compared systems">
			{#each shown as system (system.entry.id)}
				<li class="chip">
					<span class="dot" style:background={systemColor(system.slot)}></span>
					{system.label}
					<button
						type="button"
						aria-label="Remove {system.label} from the comparison"
						onclick={() => setSystems(systems.filter((id) => id !== system.entry.id))}
					>
						<Icon path={close} size={16} />
					</button>
				</li>
			{/each}
		</ul>
		{#if leaderboard && ready}
			<SystemPicker
				options={leaderboard.entries
					.filter((entry) => !systems.includes(entry.id))
					.map((entry: LeaderboardEntry) => ({
						id: entry.id,
						label: labels.get(entry.id) ?? entry.team.name,
						detail: `Run ${entry.runId}`
					}))}
				onpick={(id) => setSystems([...systems, id])}
			/>
		{/if}
	</div>

	<section class="card" aria-label="Comparison" aria-busy={!ready}>
		{#if !leaderboard || !ready}
			<p class="sr-only" role="status">Loading the comparison…</p>
			<div class="placeholder" aria-hidden="true">
				<Skeleton block width="100%" height="20rem" />
			</div>
		{:else if leaderboard.entries.length === 0}
			<p class="message">No runs on this dataset yet.</p>
		{:else if shown.length === 0}
			<p class="message">Add systems to compare them.</p>
		{:else}
			{@const counts = bestCounts(
				leaderboard.measures,
				shown.map((s) => s.entry)
			)}
			{@const chart: ShownChart =
				kind === 'precision-recall' && pair
					? {
							kind,
							pair,
							systems: shown,
							others: leaderboard.entries
								.filter((entry) => !systems.includes(entry.id))
								.map((entry) => ({ entry, label: labels.get(entry.id) ?? entry.team.name }))
						}
					: { kind: 'metrics', measures: leaderboard.measures, systems: shown }}
			<div class="controls">
				{#if pair}
					<fieldset class="segmented">
						<legend class="sr-only">Chart</legend>
						<label>
							<input type="radio" bind:group={chartKind} value="metrics" />
							<Icon path={barChart} size={18} /> Metrics
						</label>
						<label>
							<input type="radio" bind:group={chartKind} value="precision-recall" />
							<Icon path={scatterPlot} size={18} /> Precision vs recall
						</label>
					</fieldset>
					{#if kind === 'precision-recall' && pairs.length > 1}
						<fieldset class="segmented">
							<legend class="sr-only">Measures</legend>
							{#each pairs as option (option.family)}
								<label>
									<input
										type="radio"
										name="{tableId}-family"
										checked={option === pair}
										onchange={() => (family = option.family)}
									/>
									{option.family
										? option.family[0].toUpperCase() + option.family.slice(1)
										: 'Plain'}
								</label>
							{/each}
						</fieldset>
					{/if}
				{/if}
				<div class="actions">
					<DownloadMenu
						bind:printSize
						onexport={(format, size) => exportChart(chart, current?.datasetId, format, size)}
					/>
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
				<PrecisionRecallChart pair={chart.pair} systems={chart.systems} others={chart.others} />
			{:else}
				<MetricsChart measures={chart.measures} systems={chart.systems} />
			{/if}

			<ul class="summary" aria-label="Summary">
				{#each shown as system (system.entry.id)}
					<li>
						<span class="dot" style:background={systemColor(system.slot)}></span>
						<strong>{system.label}</strong>
						<span class="muted">
							best on {counts.get(system.entry.id) ?? 0} of {leaderboard.measures.length} metrics
						</span>
					</li>
				{/each}
			</ul>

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
											class="number"
											class:best={score !== undefined && score === best.get(measure.key)}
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

	.chips {
		display: contents;
		list-style: none;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		height: 2.25rem;
		padding: 0 0.25rem 0 0.75rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.5rem;
		background: var(--color-surface-raised);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.chip button {
		display: inline-flex;
		padding: 0.25rem;
		border: 0;
		border-radius: 50%;
		background: none;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.chip button:hover {
		background: var(--color-surface-mid);
		color: var(--color-text);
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

	.segmented {
		display: inline-flex;
		margin: 0;
		padding: 0;
		border: 1px solid var(--color-outline);
		border-radius: 1.125rem;
		overflow: hidden;
	}

	.segmented label {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		height: 2.25rem;
		padding: 0 0.875rem;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.segmented label + label {
		border-left: 1px solid var(--color-outline);
	}

	.segmented label:has(input:checked) {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.segmented label:has(input:focus-visible) {
		outline: 3px solid var(--focus-ring);
		outline-offset: -3px;
	}

	.segmented input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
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

	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.5rem;
		margin: 1rem 0 0;
		padding: 0;
		font-size: 0.8125rem;
		list-style: none;
	}

	.summary li {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}

	.muted {
		color: var(--color-text-muted);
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
