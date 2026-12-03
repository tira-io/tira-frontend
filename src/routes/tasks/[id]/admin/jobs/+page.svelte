<!-- Jobs that run or wait to run the task's software, and, for TIRA admins, the workers that run them. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import RefreshButton from '#lib/components/admin/RefreshButton.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import type { RunningJob, Worker } from '#lib/data/model.ts';
	import { formatDateTime, formatDuration } from '#lib/format.ts';

	const admin = getAdminState();
	onMount(() => {
		void admin.jobs.ensure();
		void admin.datasets.ensure();
		if (admin.platformAdmin) void admin.workers.ensure();
	});

	const isLoading = $derived(
		admin.jobs.status.kind === 'loading' || admin.workers.status.kind === 'loading'
	);
	const datasetNames = $derived(
		new Map(admin.datasets.value?.map((dataset) => [dataset.id, dataset.name]))
	);

	const jobColumns: Column<RunningJob>[] = $derived([
		{ id: 'team', label: 'Team', value: (row) => row.team },
		{
			id: 'dataset',
			label: 'Dataset',
			value: (row) => datasetNames.get(row.datasetId) ?? row.datasetId
		},
		{
			id: 'state',
			label: 'State',
			type: 'enum',
			value: (row) =>
				row.state === 'scheduled' ? 'Waiting' : row.state === 'running' ? 'Running' : 'Unknown'
		},
		{
			id: 'started',
			label: 'Started',
			value: (row) => row.startedAt ?? '',
			text: (row) => (row.startedAt ? formatDateTime(row.startedAt) : 'Not yet'),
			card: 'line'
		}
	]);

	const workerColumns: Column<Worker>[] = [
		{ id: 'name', label: 'Worker', value: (row) => row.name },
		{
			id: 'queues',
			label: 'Queues',
			value: (row) => row.queues.join(', '),
			card: 'line'
		},
		{
			id: 'running',
			label: 'Running',
			type: 'number',
			align: 'end',
			value: (row) => row.runningJobs
		},
		{
			id: 'finished',
			label: 'Finished',
			type: 'number',
			align: 'end',
			value: (row) => row.finishedJobs ?? 0
		},
		{
			id: 'uptime',
			label: 'Up for',
			type: 'number',
			align: 'end',
			value: (row) => row.uptime ?? 0,
			text: (row) => (row.uptime === undefined ? '–' : formatDuration(row.uptime)),
			card: 'line'
		}
	];

	function reload() {
		void admin.jobs.load();
		if (admin.platformAdmin) void admin.workers.load();
	}
</script>

<div class="sections">
	<AdminSection
		title="Jobs"
		description="Software that runs on the task's datasets right now, or waits for a free worker."
		resource={admin.jobs}
	>
		{#snippet actions()}
			<RefreshButton loading={isLoading} onrefresh={reload} />
		{/snippet}
		<Table
			label="Running jobs"
			columns={jobColumns}
			rows={admin.jobs.value ?? []}
			rowKey={(row) => row.id}
			loading={!admin.jobs.value}
			placeholderRows={3}
			searchPlaceholder="Search jobs"
			urlParam="job"
			emptyText="No jobs are running. Jobs show up here while software runs or is evaluated."
		>
			{#snippet cell({ row, column, text })}
				{#if column.id === 'started'}
					{#if row.startedAt}
						<time datetime={row.startedAt}>{formatDateTime(row.startedAt)}</time>
					{:else}
						<span class="muted">Not yet</span>
					{/if}
				{:else}
					{text}
				{/if}
			{/snippet}
			{#snippet details({ row })}
				<p class="job">Job <code>{row.id}</code></p>
				{#if row.output}
					<pre class="output">{row.output}</pre>
				{:else}
					<p class="muted">The job has written no output yet.</p>
				{/if}
			{/snippet}
		</Table>
	</AdminSection>

	{#if admin.platformAdmin}
		<AdminSection
			title="Workers"
			description="The machines that run jobs, for all tasks."
			resource={admin.workers}
		>
			<Table
				label="Workers"
				columns={workerColumns}
				rows={admin.workers.value ?? []}
				rowKey={(row) => row.name}
				loading={!admin.workers.value}
				placeholderRows={3}
				searchPlaceholder="Search workers"
				urlParam="worker"
				emptyText="No worker is connected. Jobs wait until one connects."
			>
				{#snippet cell({ row, column, text })}
					{#if column.id === 'finished' && row.finishedJobs === undefined}
						–
					{:else}
						{text}
					{/if}
				{/snippet}
			</Table>
		</AdminSection>
	{/if}
</div>

<style>
	.sections {
		display: flex;
		flex-direction: column;
		gap: 2.5rem;
	}

	.muted {
		color: var(--color-text-muted);
	}

	p.muted {
		margin: 0;
	}

	.job {
		margin: 0 0 0.5rem;
		overflow-wrap: anywhere;
	}

	.output {
		margin: 0;
		max-height: 16rem;
		overflow: auto;
		padding: 0.75rem 1rem;
		border-radius: 0.5rem;
		background: var(--color-surface-low);
		font-family: ui-monospace, monospace;
		font-size: 0.8125rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
