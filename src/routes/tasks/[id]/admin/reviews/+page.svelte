<!-- Datasets with runs that wait for a review; each links to its leaderboard, where runs are reviewed. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import RefreshButton from '#lib/components/admin/RefreshButton.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import type { MissingReviews } from '#lib/data/model.ts';

	const admin = getAdminState();
	onMount(() => {
		void admin.reviews.ensure();
		void admin.datasets.ensure();
	});

	const reviews = $derived(admin.reviews.value);
	const datasetNames = $derived(
		new Map(admin.datasets.value?.map((dataset) => [dataset.id, dataset.name]))
	);

	const columns: Column<MissingReviews>[] = $derived([
		{
			id: 'dataset',
			label: 'Dataset',
			value: (row) => datasetNames.get(row.datasetId) ?? row.datasetId,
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
	description="Runs that wait for you to check them. Open a dataset's leaderboard to review its runs."
	resource={admin.reviews}
>
	{#snippet actions()}
		<RefreshButton
			loading={admin.reviews.status.kind === 'loading'}
			onrefresh={() => admin.reviews.load()}
		/>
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
	/>
</AdminSection>
