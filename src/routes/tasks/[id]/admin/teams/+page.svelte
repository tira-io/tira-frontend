<!-- The teams registered for the task, with how many of their runs are reviewed. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import RefreshButton from '#lib/components/admin/RefreshButton.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import type { RegisteredTeam } from '#lib/data/model.ts';

	const admin = getAdminState();
	onMount(() => void admin.teams.ensure());

	const columns: Column<RegisteredTeam>[] = [
		{ id: 'team', label: 'Team', value: (row) => row.team },
		{
			id: 'token',
			label: 'Client token',
			type: 'enum',
			value: (row) => (row.hasToken ? 'Has token' : 'No token')
		},
		{ id: 'total', label: 'Runs', type: 'number', align: 'end', value: (row) => row.total },
		{
			id: 'reviewed',
			label: 'Reviewed',
			type: 'number',
			align: 'end',
			value: (row) => row.reviewed
		},
		{
			id: 'unreviewed',
			label: 'Waiting for review',
			type: 'number',
			align: 'end',
			value: (row) => row.unreviewed
		}
	];

	const teams = $derived(admin.teams.value);
</script>

<AdminSection
	title="Teams"
	description="Teams registered for the task. A team needs a client token to submit from the command line."
	resource={admin.teams}
>
	{#snippet actions()}
		<RefreshButton
			loading={admin.teams.status.kind === 'loading'}
			onrefresh={() => admin.teams.load()}
		/>
	{/snippet}
	<Table
		label="Registered teams"
		{columns}
		rows={teams ?? []}
		rowKey={(row) => row.team}
		loading={!teams}
		placeholderRows={6}
		searchPlaceholder="Search teams"
		urlParam="team"
		emptyText="No team has registered yet."
	>
		{#snippet cell({ row, column, text })}
			{#if column.id === 'team' && row.url}
				<a href={row.url} target="_blank" rel="external noopener noreferrer">{text}</a>
			{:else}
				{text}
			{/if}
		{/snippet}
	</Table>
</AdminSection>
