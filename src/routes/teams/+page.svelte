<script lang="ts">
	import Abbreviated from '#lib/components/abbreviated/Abbreviated.svelte';
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { varyingWidth } from '#lib/components/skeleton/skeleton.ts';
	import TaskPills from '#lib/components/system/TaskPills.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import { teamPath } from '#lib/paths.ts';
	import type { PageProps } from './$types';
	import type { Team } from './teams.ts';

	let { data }: PageProps = $props();

	const columns: Column<Team>[] = [
		{
			id: 'team',
			label: 'Team',
			value: (team) => team.name,
			href: (team) => teamPath(team.name),
			width: '30%'
		},
		{
			id: 'systems',
			label: 'Systems',
			type: 'number',
			value: (team) => team.systems.length,
			width: '6.5rem'
		},
		{ id: 'tasks', label: 'Tasks', value: (team) => team.taskIds.join(', ') }
	];

	let sort: SortState = $state({ columnId: 'team', direction: 'asc' });
	let filters: Filter[] = $state([]);
</script>

<svelte:head>
	<title>Teams · TIRA</title>
</svelte:head>

{#await data.teams}
	{@render body()}
{:then teams}
	{@render body(teams)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The list, or its loading state when `teams` is undefined. -->
{#snippet body(teams?: Team[])}
	<div class="container container--fluid">
		<div class="intro">
			<h1>Teams</h1>
			<p>Teams with at least one public system.</p>
		</div>

		<Table
			{columns}
			rows={teams ?? []}
			loading={!teams}
			rowKey={(team) => team.name}
			label="Teams"
			searchPlaceholder="Search teams or filter by column, e.g. systems:>5"
			compactSearchPlaceholder="Filter by team or task"
			emptyText="No teams with public systems yet."
			bind:sort
			bind:filters
		>
			{#snippet cell({ row, column, text, href })}
				{#if column.id === 'tasks'}
					<TaskPills taskIds={row.taskIds} limit={3} moreHref={teamPath(row.name)} />
				{:else if href}
					<Link {href}><Abbreviated {text} /></Link>
				{:else}
					<Abbreviated {text} />
				{/if}
			{/snippet}

			{#snippet placeholderCell({ column, index })}
				{#if column.id === 'tasks'}
					<Skeleton width={varyingWidth(index, 8, 20, 'rem')} height="1.125rem" />
				{:else if column.id === 'systems'}
					<Skeleton width={varyingWidth(index, 1, 3, 'ch')} />
				{:else}
					<Skeleton width={varyingWidth(index * 3, 30, 70)} />
				{/if}
			{/snippet}
		</Table>
	</div>
{/snippet}

<style>
	.intro {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 1rem;
		margin-block: 1rem 0.5rem;
	}

	h1 {
		margin: 0;
		font-size: 1.5rem;
		line-height: 2rem;
	}

	.intro p {
		margin: 0;
		color: var(--color-text-muted);
	}
</style>
