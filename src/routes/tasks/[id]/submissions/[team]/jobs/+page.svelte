<!--
	The team's jobs on the task: software that runs or waits for a worker, like the old frontend's
	running processes, with the output written so far and a way to stop a job.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import RefreshButton from '#lib/components/admin/RefreshButton.svelte';
	import IconButton from '#lib/components/button/IconButton.svelte';
	import { cancel } from '#lib/components/icons/icons.ts';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import FormDialog from '#lib/components/team/FormDialog.svelte';
	import { formatBackendTime } from '#lib/components/team/submissions.ts';
	import { TaskData } from '#lib/components/team/task-data.svelte.ts';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
	import type { TeamJob } from '#lib/data/model.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const team = getTeamState();
	const taskData = new TaskData(() => data);
	onMount(() => void team.jobs.ensure());

	const datasetNames = $derived(new Map(taskData.datasets.map(({ id, name }) => [id, name])));
	const STATE_LABELS = { scheduled: 'Waiting', running: 'Running' } as const;

	const columns: Column<TeamJob>[] = $derived([
		{
			id: 'software',
			label: 'Software',
			value: (row) => row.softwareName ?? row.id,
			card: 'title'
		},
		{
			id: 'dataset',
			label: 'Dataset',
			value: (row) => (row.datasetId ? (datasetNames.get(row.datasetId) ?? row.datasetId) : '')
		},
		{
			id: 'state',
			label: 'State',
			type: 'enum',
			value: (row) => (row.state ? STATE_LABELS[row.state] : 'Unknown')
		},
		{
			id: 'started',
			label: 'Started',
			value: (row) => row.startedAt ?? '',
			text: (row) => (row.startedAt ? formatBackendTime(row.startedAt) : 'Not yet'),
			card: 'line'
		}
	]);

	let stopping: TeamJob | undefined = $state();

	async function stop(job: TeamJob) {
		await team.act((service, submitter) => service.stopJob(submitter, team.taskId, job.id));
		stopping = undefined;
		team.jobs.update((rows) => rows.filter((row) => row.id !== job.id));
		notify.success({
			title: 'Job stopped',
			description: `${job.softwareName ?? job.id} no longer runs.`
		});
		await team.jobs.load();
	}
</script>

<AdminSection
	title="Jobs"
	description="Your team's software that runs on the task's datasets right now, or waits for a free worker."
	resource={team.jobs}
>
	{#snippet actions()}
		<RefreshButton
			loading={team.jobs.status.kind === 'loading'}
			onrefresh={() => team.jobs.load()}
		/>
	{/snippet}
	<Table
		label="Your jobs"
		{columns}
		rows={team.jobs.value ?? []}
		rowKey={(row) => row.id}
		loading={!team.jobs.value}
		placeholderRows={3}
		searchPlaceholder="Search jobs"
		urlParam={null}
		emptyText="No jobs are running. Run a software to see it here until it is done."
	>
		{#snippet details({ row })}
			<p class="job">Job <code>{row.id}</code></p>
			{#if row.output}
				<pre class="output">{row.output}</pre>
			{:else}
				<p class="muted">The job has written no output yet.</p>
			{/if}
		{/snippet}
		{#snippet rowActions({ row })}
			<IconButton
				label="Stop {row.softwareName ?? row.id}"
				icon={cancel}
				tone="danger"
				onclick={() => (stopping = row)}
			/>
		{/snippet}
	</Table>
</AdminSection>

{#if stopping}
	{@const job = stopping}
	<FormDialog
		title="Stop job"
		submitLabel="Stop job"
		submitIcon={cancel}
		danger
		compact
		onclose={() => (stopping = undefined)}
		onsubmit={() => stop(job)}
	>
		<p class="confirm">
			Stop <strong>{job.softwareName ?? job.id}</strong>
			{#if job.datasetId}on {datasetNames.get(job.datasetId) ?? job.datasetId}{/if}? Its output so
			far is discarded; you can run the software again later.
		</p>
	</FormDialog>
{/if}

<style>
	.job {
		margin: 0 0 0.5rem;
		overflow-wrap: anywhere;
	}

	.muted {
		margin: 0;
		color: var(--color-text-muted);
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

	.confirm {
		margin: 0;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}
</style>
