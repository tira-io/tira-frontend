<!-- For TIRA admins: the Docker software of each team, and on how many datasets it ran. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import InfoNote from '#lib/components/submit/InfoNote.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import type { SoftwareExecution, TeamSoftware } from '#lib/data/model.ts';

	const admin = getAdminState();
	onMount(() => {
		if (!admin.platformAdmin) return;
		void admin.teamSoftware.ensure();
		void admin.executions.ensure();
	});

	const softwareColumns: Column<TeamSoftware>[] = [
		{ id: 'team', label: 'Team', value: (row) => row.team },
		{
			id: 'software',
			label: 'Software',
			type: 'number',
			align: 'end',
			value: (row) => row.softwareCount
		},
		{
			id: 'deleted',
			label: 'Deleted',
			type: 'number',
			align: 'end',
			value: (row) => row.deletedSoftwareCount
		}
	];

	const executionColumns: Column<SoftwareExecution>[] = [
		{ id: 'software', label: 'Software', value: (row) => row.software || row.softwareId },
		{ id: 'team', label: 'Team', value: (row) => row.team },
		{
			id: 'datasets',
			label: 'Datasets',
			type: 'number',
			align: 'end',
			value: (row) => row.datasets
		},
		{ id: 'runs', label: 'Runs', type: 'number', align: 'end', value: (row) => row.runs }
	];
</script>

{#if !admin.platformAdmin}
	<AdminSection title="Software">
		<InfoNote text="Only TIRA admins see the software of the teams." />
	</AdminSection>
{:else}
	<div class="sections">
		<AdminSection
			title="Software"
			description="Docker submissions per team, including software the team deleted."
			resource={admin.teamSoftware}
		>
			<Table
				label="Software per team"
				columns={softwareColumns}
				rows={admin.teamSoftware.value ?? []}
				rowKey={(row) => row.team}
				loading={!admin.teamSoftware.value}
				placeholderRows={5}
				searchPlaceholder="Search teams"
				urlParam="software"
				emptyText="No team has submitted software yet."
			/>
		</AdminSection>

		<AdminSection
			title="Executions"
			description="On how many datasets each software ran. Software that never ran has no runs."
			resource={admin.executions}
		>
			<Table
				label="Executions per software"
				columns={executionColumns}
				rows={admin.executions.value ?? []}
				rowKey={(row) => `${row.team}/${row.softwareId}`}
				loading={!admin.executions.value}
				placeholderRows={5}
				searchPlaceholder="Search software, e.g. runs:<1"
				urlParam="execution"
				emptyText="No software has run yet."
			/>
		</AdminSection>
	</div>
{/if}

<style>
	.sections {
		display: flex;
		flex-direction: column;
		gap: 2.5rem;
	}
</style>
