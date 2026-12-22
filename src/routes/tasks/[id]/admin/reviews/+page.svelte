<!--
	Datasets with runs that wait for a review. Expanding a dataset lists those runs, each opened for
	review in place, like the old frontend's review overview; the dataset links to its leaderboard.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import RefreshButton from '#lib/components/admin/RefreshButton.svelte';
	import { ReviewQueue } from '#lib/components/admin/review-queue.svelte.ts';
	import UnreviewedRuns from '#lib/components/admin/UnreviewedRuns.svelte';
	import RunInspectionDialog from '#lib/components/runs/RunInspectionDialog.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import { getRunService } from '#lib/data/index.ts';
	import type { LeaderboardEntry, MissingReviews } from '#lib/data/model.ts';
	import { session } from '#lib/session/session.svelte.ts';

	const admin = getAdminState();
	onMount(() => {
		void admin.reviews.ensure();
		void admin.datasets.ensure();
	});

	const onsignedout = () => void session.refresh();
	const runService = () => getRunService();
	const queue = new ReviewQueue(admin.taskId, runService, onsignedout);

	const reviews = $derived(admin.reviews.value);
	const datasetNames = $derived(
		new Map(admin.datasets.value?.map((dataset) => [dataset.id, dataset.name]))
	);
	const nameOf = (datasetId: string) => datasetNames.get(datasetId) ?? datasetId;

	let reviewing: { run: LeaderboardEntry; datasetId: string } | undefined = $state();
	/** A review was saved, so the counts and lists are loaded again when the dialog closes. */
	let reviewChanged = false;

	function closeReview() {
		reviewing = undefined;
		if (!reviewChanged) return;
		reviewChanged = false;
		void admin.reviews.load();
		queue.reloadLoaded();
	}

	function reloadAll() {
		void admin.reviews.load();
		queue.reloadLoaded();
	}

	const columns: Column<MissingReviews>[] = $derived([
		{
			id: 'dataset',
			label: 'Dataset',
			value: (row) => nameOf(row.datasetId),
			href: (row) =>
				resolve('/tasks/[id]/leaderboard/[dataset]', { id: admin.taskId, dataset: row.datasetId })
		},
		{
			id: 'unreviewed',
			label: 'Waiting for review',
			type: 'number',
			align: 'end',
			value: (row) => row.unreviewed
		},
		{
			id: 'submissions',
			label: 'Runs',
			type: 'number',
			align: 'end',
			value: (row) => row.submissions
		}
	]);
</script>

<AdminSection
	title="Reviews"
	description="Runs that wait for you to check them. Expand a dataset to review its runs here, or open its leaderboard."
	resource={admin.reviews}
>
	{#snippet actions()}
		<RefreshButton loading={admin.reviews.status.kind === 'loading'} onrefresh={reloadAll} />
	{/snippet}
	<Table
		label="Datasets with runs to review"
		{columns}
		rows={reviews ?? []}
		rowKey={(row) => row.datasetId}
		loading={!reviews}
		placeholderRows={3}
		urlParam={null}
		sort={{ columnId: 'unreviewed', direction: 'desc' }}
		emptyText="Every run is reviewed."
	>
		{#snippet details({ row })}
			<UnreviewedRuns
				runs={queue.of(row.datasetId)}
				datasetName={nameOf(row.datasetId)}
				onreview={(run) => (reviewing = { run, datasetId: row.datasetId })}
			/>
		{/snippet}
	</Table>
</AdminSection>

{#if reviewing}
	{@const { run, datasetId } = reviewing}
	<RunInspectionDialog
		run={{ team: run.team.id, datasetId, runId: run.runId }}
		listed={run}
		title="Run {run.runId} of {run.team.name}"
		service={runService}
		reviewer
		admin={admin.platformAdmin}
		{onsignedout}
		onchange={() => (reviewChanged = true)}
		onclose={closeReview}
	/>
{/if}
