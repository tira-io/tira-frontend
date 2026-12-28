<!--
	@component
	The leaderboard of a task on one dataset: a compact table of all runs with their scores, with
	the best score per measure in bold, the viewer's own runs highlighted, and a selection of runs
	to compare.
-->
<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { SvelteSet } from 'svelte/reactivity';
	import Abbreviated from '#lib/components/abbreviated/Abbreviated.svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { compare, download, file } from '#lib/components/icons/icons.ts';
	import { rememberCount, rememberedCount } from '#lib/components/skeleton/skeleton.ts';
	import { serializeFilter } from '#lib/components/table/filtering.ts';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import RunDetailsDialog from '#lib/components/runs/RunDetailsDialog.svelte';
	import RunInspectionDialog from '#lib/components/runs/RunInspectionDialog.svelte';
	import {
		combineStreamed,
		getRunService,
		type Leaderboard,
		type LeaderboardEntry,
		type Streamed,
		type Task
	} from '#lib/data/index.ts';
	import { bestScores, formatScore } from '#lib/leaderboard/leaderboard.ts';
	import type { LeaderboardContent, LeaderboardData } from '#lib/leaderboard/load.ts';
	import { withQuery } from '#lib/paths.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import ColumnPicker from './ColumnPicker.svelte';
	import DatasetSelect from './DatasetSelect.svelte';
	import RunDetails from './RunDetails.svelte';
	import RunStatus, { runStatusText } from './RunStatus.svelte';

	/** Six measures fit next to the other columns; more can be shown with the column picker. */
	const VISIBLE_MEASURES = 6;
	/** Starts the column ID of every measure, followed by the measure's key. */
	const MEASURE_PREFIX = 'measure:';
	/** The query parameter of the filters. */
	const FILTER_PARAM = 'filter';

	let {
		data,
		task
	}: {
		data: LeaderboardData;
		/** The task, to offer its reviewers to review runs. Without it, nobody reviews here. */
		task?: Streamed<Task>;
	} = $props();

	// Who reviews is known in the browser only: prerendered pages contain nobody's data.
	let loadedTask: Task | undefined = $state.raw();
	$effect(() => {
		Promise.resolve(task).then(
			(value) => (loadedTask = value),
			() => (loadedTask = undefined)
		);
	});
	const reviewer = $derived(canAdministerTask(session.viewer, loadedTask));
	const admin = $derived(isPlatformAdmin(session.viewer));
	/** The service is created on first use, in the browser. */
	const runService = () => getRunService();
	const onsignedout = () => void session.refresh();

	let reproducing: LeaderboardEntry | undefined = $state();
	let reviewing: { entry: LeaderboardEntry; datasetId: string } | undefined = $state();
	/** A review changed the run, so the leaderboard is loaded again when the dialog closes. */
	let reviewChanged = false;

	function closeReview() {
		reviewing = undefined;
		if (reviewChanged) void invalidateAll();
		reviewChanged = false;
	}

	// The view's state outlives its loading state and the switch between datasets.
	let filters: Filter[] = $state([]);
	const selected = new SvelteSet<string | number>();
	const hidden = new SvelteSet<string>();
	let chosenSort: { datasetId: string | undefined; sort: SortState } | undefined = $state();
	/** The dataset whose runs are shown, to tell when another one is opened. */
	let shownDataset: string | undefined;

	const content = $derived(combineStreamed<LeaderboardContent>(data));
	const taskId = $derived(page.params.id ?? '');
	/** Remembers how many measure columns the task's leaderboard showed, for the placeholders. */
	const measureCountKey = $derived(`measures:${taskId}`);

	function sortOf(leaderboard: Leaderboard | undefined, datasetId: string | undefined): SortState {
		if (chosenSort && chosenSort.datasetId === datasetId) return chosenSort.sort;
		const sort = leaderboard?.defaultSort;
		return sort ? { columnId: MEASURE_PREFIX + sort.measure, direction: sort.direction } : null;
	}

	/** Opens another dataset with the same filters: they live in the URL, so they go along. */
	function selectDataset(datasetId: string) {
		const path = resolve('/tasks/[id]/evaluations/[dataset]', { id: taskId, dataset: datasetId });
		void goto(withQuery(path, { [FILTER_PARAM]: filters.map(serializeFilter) }), {
			reset: false
		});
	}

	function columnsFor(leaderboard: Leaderboard | undefined): Column<LeaderboardEntry>[] {
		const measures: Column<LeaderboardEntry>[] = leaderboard
			? leaderboard.measures.map((measure) => ({
					id: MEASURE_PREFIX + measure.key,
					label: measure.label,
					type: 'number',
					// A missing score is '' so it sorts after all scores and fails number filters.
					value: (entry) => entry.scores[measure.key] ?? ''
				}))
			: // While loading: as many measure columns as last time.
				Array.from({ length: rememberedCount(measureCountKey, 4) }, (_, index) => ({
					id: MEASURE_PREFIX + index,
					label: '',
					type: 'number',
					value: () => '',
					sortable: false
				}));
		const all: Column<LeaderboardEntry>[] = [
			{
				id: 'team',
				label: 'Team',
				value: (entry) => entry.team.name,
				searchText: (entry) => `${entry.team.name} ${entry.approach ?? ''}`
			},
			{
				// The status icons and the run's files. Cards show the status as text; the files are
				// in the details there.
				id: 'info',
				label: 'Info',
				value: runStatusText,
				sortable: false,
				searchable: false,
				card: 'line'
			},
			{
				id: 'approach',
				label: 'Approach',
				value: (entry) => entry.approach ?? '–'
			},
			{ id: 'run', label: 'Run', value: (entry) => entry.runId },
			...measures
		];
		return all.filter((column) => !hidden.has(column.id));
	}

	function compareHref(datasetId: string | undefined) {
		const path = resolve('/tasks/[id]/compare/[[dataset]]', { id: taskId, dataset: datasetId });
		return withQuery(path, { systems: [...selected].join(',') });
	}

	// A new dataset has other runs and measures: start with its defaults.
	$effect(() => {
		Promise.resolve(data.datasetId).then((datasetId) => {
			if (datasetId === shownDataset) return;
			if (shownDataset !== undefined) selected.clear();
			shownDataset = datasetId;
		});
	});
	$effect(() => {
		Promise.resolve(data.leaderboard).then((leaderboard) => {
			if (!leaderboard) return;
			rememberCount(measureCountKey, Math.min(leaderboard.measures.length, VISIBLE_MEASURES));
			hidden.clear();
			if (!leaderboard.entries.some((entry) => entry.approach)) hidden.add('approach');
			for (const measure of leaderboard.measures.slice(VISIBLE_MEASURES)) {
				hidden.add(MEASURE_PREFIX + measure.key);
			}
		});
	});
</script>

{#await content}
	{@render view()}
{:then current}
	{@render view(current)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

{#if reproducing}
	<RunDetailsDialog
		{taskId}
		run={{ team: reproducing.team.id, runId: reproducing.runId }}
		service={runService}
		{onsignedout}
		onclose={() => (reproducing = undefined)}
	/>
{/if}

{#if reviewing}
	{@const { entry, datasetId } = reviewing}
	<RunInspectionDialog
		run={{ team: entry.team.id, datasetId, runId: entry.runId }}
		listed={entry}
		title="Run {entry.runId} of {entry.team.name}"
		service={runService}
		{reviewer}
		{admin}
		{onsignedout}
		onchange={() => (reviewChanged = true)}
		onclose={closeReview}
	/>
{/if}

<!-- The leaderboard, or its loading state without `current`. -->
{#snippet view(current?: LeaderboardContent)}
	{@const leaderboard = current?.leaderboard}
	{@const best = leaderboard ? bestScores(leaderboard.measures, leaderboard.entries) : new Map()}
	{#if current && !current.datasetId}
		<p class="empty">This task has no datasets yet.</p>
	{:else}
		<Table
			columns={columnsFor(leaderboard)}
			rows={leaderboard ? [...leaderboard.entries] : []}
			loading={!leaderboard}
			placeholderRows={8}
			rowKey={(entry) => entry.id}
			label="Runs"
			emptyText="No runs on this dataset yet."
			searchPlaceholder="Filter by team or approach, e.g. micro-f:>0.2"
			compactSearchPlaceholder="Filter by team"
			bind:filters
			urlParam={FILTER_PARAM}
			bind:sort={
				() => sortOf(leaderboard, current?.datasetId),
				(sort) => (chosenSort = { datasetId: current?.datasetId, sort })
			}
			selection={{ selected, label: (entry) => `${entry.team.name}, run ${entry.runId}` }}
			highlight={(entry) => entry.ownedByViewer}
		>
			{#snippet toolbarStart()}
				<DatasetSelect
					datasets={current?.datasets}
					value={current?.datasetId}
					onselect={selectDataset}
				/>
			{/snippet}

			{#snippet toolbarEnd()}
				{#if selected.size > 0}
					<span class="selection">{selected.size} selected</span>
					<Button label="Compare selected" icon={compare} href={compareHref(current?.datasetId)} />
					<button type="button" class="link" onclick={() => selected.clear()}>Clear</button>
				{/if}
				{#if leaderboard}
					<ColumnPicker
						columns={[
							{ id: 'info', label: 'Info' },
							{ id: 'approach', label: 'Approach' },
							{ id: 'run', label: 'Run' },
							...leaderboard.measures.map((m) => ({ id: MEASURE_PREFIX + m.key, label: m.label }))
						]}
						{hidden}
					/>
				{/if}
			{/snippet}

			{#snippet cell({ row, column, text })}
				{#if column.id === 'team'}
					{#if row.team.url}
						<a class="team" href={row.team.url} rel="external noopener">{row.team.name}</a>
					{:else}
						<span class="team">{row.team.name}</span>
					{/if}
					{#if row.ownedByViewer}<span class="own">Your run</span>{/if}
				{:else if column.id === 'info'}
					<span class="info">
						<RunStatus entry={row} />
						{#if row.links.download || row.links.serp}
							<span class="links">
								{#if row.links.download}
									<a
										href={row.links.download}
										rel="external"
										aria-label="Download run {row.runId} of {row.team.name}"
										title="Download run"
									>
										<Icon path={download} size={17} />
									</a>
								{/if}
								{#if row.links.serp}
									<a
										href={row.links.serp}
										rel="external"
										aria-label="Search results of run {row.runId} of {row.team.name}"
										title="Search results"
									>
										<Icon path={file} size={17} />
									</a>
								{/if}
							</span>
						{/if}
					</span>
				{:else if column.id.startsWith(MEASURE_PREFIX)}
					{@const key = column.id.slice(MEASURE_PREFIX.length)}
					{@const score = row.scores[key]}
					<span class={{ best: score !== undefined && score === best.get(key) }}>
						{formatScore(score)}
					</span>
				{:else}
					<Abbreviated {text} />
				{/if}
			{/snippet}

			{#snippet details({ row })}
				{@const datasetId = current?.datasetId}
				<RunDetails
					entry={row}
					measures={leaderboard?.measures ?? []}
					onreproduce={() => (reproducing = row)}
					onreview={reviewer && datasetId
						? () => (reviewing = { entry: row, datasetId })
						: undefined}
				/>
			{/snippet}
		</Table>
	{/if}
{/snippet}

<style>
	.empty {
		color: var(--color-text-muted);
	}

	.team {
		font-weight: 600;
	}

	.own {
		margin-left: 0.5rem;
		padding: 0 0.375rem;
		border-radius: 0.375rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.6875rem;
		font-weight: 600;
		line-height: 1.125rem;
	}

	.best {
		color: var(--color-primary);
		font-weight: 700;
	}

	/* Centred in the row like the text beside it, not on the text's baseline (which sits too high). */
	.info {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		vertical-align: middle;
	}

	/* The links are actions, set apart from the status by a thin divider. */
	.links {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding-left: 0.5rem;
		border-left: 1px solid var(--color-outline-variant);
	}

	.links a {
		display: inline-flex;
		color: var(--color-text-muted);
	}

	.links a :global(svg) {
		display: block;
	}

	.links a:hover {
		color: var(--color-primary);
	}

	.selection {
		color: var(--color-text);
		font-weight: 600;
		white-space: nowrap;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>
