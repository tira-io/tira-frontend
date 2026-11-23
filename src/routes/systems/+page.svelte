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
	import type { System } from '#lib/data/index.ts';
	import { systemPath, teamPath } from '#lib/paths.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const columns: Column<System>[] = [
		{
			id: 'team',
			label: 'Team',
			value: (system) => system.team,
			href: (system) => teamPath(system.team),
			width: '22%',
			card: 'line'
		},
		{
			id: 'system',
			label: 'System',
			value: (system) => system.name,
			href: systemPath,
			width: '30%',
			card: 'title'
		},
		{
			id: 'tasks',
			label: 'Tasks',
			value: (system) => system.taskIds.join(', ')
		}
	];

	let sort: SortState = $state({ columnId: 'team', direction: 'asc' });
	let filters: Filter[] = $state([]);
</script>

<svelte:head>
	<title>Systems · TIRA</title>
</svelte:head>

{#await data.systems}
	{@render body()}
{:then systems}
	{@render body(systems)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The list, or its loading state when `systems` is undefined. -->
{#snippet body(systems?: System[])}
	<div class="container container--fluid">
		<div class="intro">
			<h1>Systems</h1>
			<p>Systems with at least one positively reviewed and published run.</p>
		</div>

		<Table
			{columns}
			rows={systems ?? []}
			loading={!systems}
			rowKey={(system) => `${system.team}/${system.name}`}
			label="Systems"
			searchPlaceholder="Search systems or filter by column, e.g. tasks:clickbait"
			compactSearchPlaceholder="Filter by team, system or task"
			emptyText="No public systems yet."
			bind:sort
			bind:filters
		>
			{#snippet cell({ row, column, text, href })}
				{#if column.id === 'tasks'}
					<TaskPills taskIds={row.taskIds} limit={2} moreHref={systemPath(row)} />
				{:else if href}
					<Link {href}><Abbreviated {text} /></Link>
				{:else}
					<Abbreviated {text} />
				{/if}
			{/snippet}

			{#snippet placeholderCell({ column, index })}
				{#if column.id === 'tasks'}
					<Skeleton width={varyingWidth(index, 8, 14, 'rem')} height="1.125rem" />
				{:else}
					<Skeleton width={varyingWidth(index * 4 + column.id.length, 30, 70)} />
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
