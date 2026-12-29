<!--
	@component
	The runs of one software or upload group of a team, with their scores and what the viewer may do
	with each run: inspect it, publish it, start another evaluation, see how to reproduce it, read its
	`ir_metadata`, and delete it (after a confirmation; published and valid runs cannot be deleted).
	Reviewers also review runs in the inspection; TIRA admins publish runs, blind them in the
	inspection and compare two selected runs side by side.

	Changes are sent on a click only, one at a time per run, and never repeated on their own. The
	owner can load the runs again with `reload()`, e.g. after starting the software.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { RunService } from '#lib/data/run-service.ts';
	import type {
		DatasetId,
		RunReview,
		RunSelection,
		TaskId,
		TeamId,
		TeamRun,
		TeamRuns
	} from '#lib/data/model.ts';
	import { describeFailure, isSignedOut } from '../admin/failure.ts';
	import { Resource } from '../admin/resource.svelte.ts';
	import Button from '../button/Button.svelte';
	import IconButton from '../button/IconButton.svelte';
	import {
		article,
		compare,
		deleteIcon,
		file,
		refresh,
		science,
		terminal,
		visibility,
		visibilityOff
	} from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import { notify } from '../notification/notifications.svelte.ts';
	import Table from '../table/Table.svelte';
	import { comparisonPair, REVIEW_LABELS, runActions } from './run-actions.ts';
	import { datasetNamer, MEASURE_PREFIX, teamRunColumns } from './run-columns.ts';
	import RunDetailsDialog from './RunDetailsDialog.svelte';
	import RunInspectionDialog from './RunInspectionDialog.svelte';
	import RunMetadataDialog from './RunMetadataDialog.svelte';

	let {
		taskId,
		team,
		selection,
		service,
		datasets = [],
		reviewer = false,
		admin = false,
		onsignedout
	}: {
		taskId: TaskId;
		team: TeamId;
		selection: RunSelection;
		/** Pass `getRunService` from `#lib/data`, or `TeamState.runService`. */
		service: () => Promise<RunService>;
		/** The task's datasets, to name them; IDs are shown for the others. */
		datasets?: readonly { readonly id: DatasetId; readonly name: string }[];
		/** The viewer reviews the task's runs (organizers of the task, admins). */
		reviewer?: boolean;
		/** The viewer is a TIRA admin: publishes and blinds runs and compares them (DiffIR). */
		admin?: boolean;
		onsignedout?: () => void;
	} = $props();

	const report = (reason: unknown) => {
		if (isSignedOut(reason)) onsignedout?.();
	};

	/** The service once created, for what needs no request (the comparison link). */
	let instance: RunService | undefined = $state.raw();
	const runs = new Resource<TeamRuns>(async () => {
		instance = await service();
		return instance.listTeamRuns(taskId, team, selection);
	}, report);

	/** Loads the runs again, keeping the current ones visible meanwhile. */
	export function reload(): Promise<void> {
		return runs.load();
	}

	// Loads the runs, and again for another team or selection.
	const key = $derived(`${taskId}\n${team}\n${JSON.stringify(selection)}`);
	$effect(() => {
		void key;
		untrack(() => {
			selected.clear();
			void runs.load();
		});
	});

	const viewer = $derived({ reviewer, admin });
	const datasetName = $derived(datasetNamer(datasets));
	const columns = $derived(teamRunColumns(runs.value?.measures ?? [], datasetName));
	const selected = new SvelteSet<string | number>();
	const pair = $derived(comparisonPair(selected));
	const comparisonUrl = $derived(pair && instance?.getComparisonUrl(taskId, pair));

	/** The run an action is pending for; its buttons are disabled meanwhile. */
	let busy: string | undefined = $state();
	let inspecting: TeamRun | undefined = $state();
	let reproducing: TeamRun | undefined = $state();
	let reading: TeamRun | undefined = $state();
	let deleting: TeamRun | undefined = $state();
	let deleteFailure: string | undefined = $state();

	const runName = (run: TeamRun) => `run ${run.runId} on ${datasetName(run.datasetId)}`;
	const refOf = (run: TeamRun) => ({ team, datasetId: run.datasetId, runId: run.runId });

	function replace(runId: string, change: (run: TeamRun) => TeamRun) {
		runs.update((current) => ({
			...current,
			entries: current.entries.map((run) => (run.runId === runId ? change(run) : run))
		}));
	}

	async function act(run: TeamRun, action: (service: RunService) => Promise<void>) {
		if (busy) return false;
		busy = run.runId;
		try {
			await action(await service());
			return true;
		} catch (reason) {
			notify.error({
				title: `Could not change ${runName(run)}`,
				description: describeFailure(reason)
			});
			report(reason);
			return false;
		} finally {
			busy = undefined;
		}
	}

	async function togglePublished(run: TeamRun) {
		const published = !run.published;
		if (await act(run, (s) => s.setPublished(refOf(run), published))) {
			replace(run.runId, (current) => ({ ...current, published }));
			// The leaderboard lists evaluations; without one there is nothing to show yet.
			const evaluated = Object.keys(run.scores).length > 0;
			notify.success({
				title: published ? 'Run published' : 'Run unpublished',
				description: !published
					? `${runName(run)} is no longer shown in the evaluations.`
					: evaluated
						? `${runName(run)} is shown in the evaluations.`
						: `${runName(run)} has no scores yet, so the evaluations do not show it. Publish it again once it was evaluated.`
			});
		}
	}

	async function evaluate(run: TeamRun) {
		if (await act(run, (s) => s.evaluateRun(refOf(run)))) {
			notify.success({
				title: 'Evaluation started',
				description: `The scores of ${runName(run)} appear here once it has finished.`
			});
			void runs.load();
		}
	}

	async function confirmDelete() {
		const run = deleting;
		if (!run || busy) return;
		busy = run.runId;
		deleteFailure = undefined;
		try {
			await (await service()).deleteRun(refOf(run));
			deleting = undefined;
			selected.delete(run.runId);
			notify.success({ title: 'Run deleted', description: `${runName(run)} was deleted.` });
			void runs.load();
		} catch (reason) {
			deleteFailure = describeFailure(reason);
			report(reason);
		} finally {
			busy = undefined;
		}
	}

	function reviewed(run: TeamRun, review: RunReview) {
		replace(run.runId, (current) => ({
			...current,
			review: review.state,
			published: review.published,
			blinded: review.blinded,
			reviewComment: review.comment.trim() ? review.comment : undefined
		}));
	}
</script>

<div class="panel">
	{#if runs.status.kind === 'failed'}
		<div class="failure" role="alert">
			<p>{runs.status.message}</p>
			<Button
				label="Try again"
				icon={refresh}
				variant="outlined"
				onclick={() => void runs.load()}
			/>
		</div>
	{:else}
		<Table
			label="Runs"
			{columns}
			rows={runs.value ? [...runs.value.entries] : []}
			rowKey={(run) => run.runId}
			loading={!runs.value}
			placeholderRows={3}
			urlParam={null}
			searchPlaceholder="Search runs"
			emptyText="No runs yet. Runs show up here once the software has run or a run file was uploaded."
			sort={{ columnId: 'run', direction: 'desc' }}
			selection={admin ? { selected, label: (run) => `Select ${runName(run)}` } : undefined}
		>
			{#snippet toolbarEnd()}
				{#if admin}
					{#if comparisonUrl}
						<Button
							label="Compare selected"
							icon={compare}
							variant="outlined"
							externalHref={comparisonUrl}
						/>
					{:else}
						<span class="hint">Select two runs to compare them</span>
					{/if}
				{/if}
				<IconButton
					label="Load the runs again"
					icon={refresh}
					disabled={runs.status.kind === 'loading'}
					onclick={() => void runs.load()}
				/>
			{/snippet}

			{#snippet cell({ row, column, text })}
				{#if column.id === 'run'}
					<code>{row.runId}</code>
				{:else if column.id === 'state'}
					<span class={['state', row.review]}>{REVIEW_LABELS[row.review]}</span>
					<span class="muted">
						{row.published ? 'Published' : 'Not published'}{row.blinded ? ' · Output hidden' : ''}
					</span>
				{:else if column.id.startsWith(MEASURE_PREFIX)}
					<span class="score">{text}</span>
				{:else}
					{text}
				{/if}
			{/snippet}

			{#snippet details({ row })}
				{@const allowed = runActions(row, viewer)}
				{@const pending = busy === row.runId}
				<div class="details">
					<dl>
						{#if row.approach}
							<div>
								<dt>Approach</dt>
								<dd>{row.approach}</dd>
							</div>
						{/if}
						<div>
							<dt>Submitted as</dt>
							<dd>{row.submission === 'upload' ? 'Uploaded run file' : 'Software run on TIRA'}</dd>
						</div>
						<div>
							<dt>Review comment</dt>
							<dd class="comment">{row.reviewComment ?? 'None'}</dd>
						</div>
					</dl>
					{#if row.links.download || row.links.results || row.links.serp || row.links.code}
						<p class="links">
							{#if row.links.download}<a href={row.links.download} rel="external">
									Download run
								</a>{/if}
							{#if row.links.results}
								<a href={row.links.results} rel="external">Download evaluation</a>
							{/if}
							{#if row.links.serp}
								<a href={row.links.serp} rel="external" target="_blank">Search results</a>
							{/if}
							{#if row.links.code}<a href={row.links.code} rel="external noopener">Code</a>{/if}
						</p>
					{/if}
					<!-- Further actions: in the row they would push the scores and the main actions out of view. -->
					<div class="more" role="group" aria-label="More for {runName(row)}">
						<Button
							label="Evaluate again"
							icon={science}
							variant="outlined"
							disabled={pending}
							onclick={() => void evaluate(row)}
						/>
						<Button
							label="How to reproduce"
							icon={terminal}
							variant="outlined"
							onclick={() => (reproducing = row)}
						/>
						{#if row.metadataNames.length > 0}
							<Button
								label="Metadata"
								icon={file}
								variant="outlined"
								onclick={() => (reading = row)}
							/>
						{/if}
						<Button
							label="Delete run"
							icon={deleteIcon}
							variant="outlined"
							disabled={pending || !allowed.delete}
							onclick={() => {
								deleteFailure = undefined;
								deleting = row;
							}}
						/>
						{#if !allowed.delete}<span class="hint">{allowed.deleteBlocked}</span>{/if}
					</div>
				</div>
			{/snippet}

			{#snippet rowActions({ row })}
				{@const allowed = runActions(row, viewer)}
				{@const pending = busy === row.runId}
				<IconButton
					label="{allowed.review ? 'Review' : 'Inspect'} {runName(row)}"
					icon={article}
					onclick={() => (inspecting = row)}
				/>
				{#if allowed.publish}
					<IconButton
						label="{row.published ? 'Unpublish' : 'Publish'} {runName(row)}"
						icon={row.published ? visibilityOff : visibility}
						disabled={pending}
						onclick={() => void togglePublished(row)}
					/>
				{/if}
			{/snippet}
		</Table>
	{/if}
</div>

{#if inspecting}
	{@const run = inspecting}
	<RunInspectionDialog
		run={refOf(run)}
		listed={run}
		title="Run {run.runId} on {datasetName(run.datasetId)}"
		{service}
		{reviewer}
		{admin}
		{onsignedout}
		onchange={(review) => reviewed(run, review)}
		onclose={() => (inspecting = undefined)}
	/>
{/if}

{#if reproducing}
	<RunDetailsDialog
		{taskId}
		run={refOf(reproducing)}
		{service}
		{onsignedout}
		onclose={() => (reproducing = undefined)}
	/>
{/if}

{#if reading}
	<RunMetadataDialog
		{taskId}
		run={refOf(reading)}
		names={reading.metadataNames}
		{service}
		{onsignedout}
		onclose={() => (reading = undefined)}
	/>
{/if}

{#if deleting}
	{@const run = deleting}
	{#snippet footer()}
		<Button
			label="Cancel"
			variant="text"
			disabled={busy === run.runId}
			onclick={() => (deleting = undefined)}
		/>
		<span class="spacer"></span>
		<Button
			label="Delete run"
			icon={deleteIcon}
			variant="danger"
			disabled={busy === run.runId}
			onclick={confirmDelete}
		/>
	{/snippet}
	<Modal title="Delete run" size="compact" onclose={() => (deleting = undefined)} {footer}>
		<p class="confirm">
			Delete {runName(run)}? Its evaluations are deleted with it. This cannot be undone.
		</p>
		{#if deleteFailure}<p class="problem" role="alert">{deleteFailure}</p>{/if}
	</Modal>
{/if}

<style>
	.panel {
		min-width: 0;
	}

	.state {
		font-weight: 600;
	}

	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}

	.state.valid {
		color: var(--color-success);
	}

	.state.invalid {
		color: var(--color-error);
	}

	.muted,
	.hint {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.muted {
		display: block;
	}

	.score {
		font-variant-numeric: tabular-nums;
	}

	.details {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	dl {
		display: grid;
		gap: 0.375rem;
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr);
		gap: 0.75rem;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.comment {
		white-space: pre-wrap;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		margin: 0;
	}

	.confirm,
	.problem {
		margin: 0;
	}

	.problem {
		margin-top: 0.75rem;
		color: var(--color-error);
	}

	.spacer {
		flex: 1;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border-radius: 1rem;
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.failure p {
		flex: 1;
		margin: 0;
	}
</style>
