<script lang="ts">
	import Abbreviated from '#lib/components/abbreviated/Abbreviated.svelte';
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { varyingWidth } from '#lib/components/skeleton/skeleton.ts';
	import TaskPills from '#lib/components/system/TaskPills.svelte';
	import CellBadge from '#lib/components/table/CellBadge.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import type { System } from '#lib/data/index.ts';
	import { SYSTEM_KIND_LABELS } from '#lib/data/labels.ts';
	import { systemPath } from '#lib/paths.ts';
	import type { PageProps } from './$types';

	let { data, params }: PageProps = $props();

	const columns: Column<System>[] = [
		{
			id: 'system',
			label: 'System',
			value: (system) => system.name,
			href: systemPath,
			width: '35%'
		},
		{
			id: 'type',
			label: 'Type',
			type: 'enum',
			value: (system) => SYSTEM_KIND_LABELS[system.kind],
			width: '7rem'
		},
		{ id: 'tasks', label: 'Tasks', value: (system) => system.taskIds.join(', ') }
	];

	let sort: SortState = $state({ columnId: 'system', direction: 'asc' });
	let filters: Filter[] = $state([]);
</script>

<svelte:head>
	<title>{params.team} · TIRA</title>
</svelte:head>

{#await data.systems}
	{@render body()}
{:then systems}
	{@render body(systems)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The team's systems, or their loading state when `systems` is undefined. -->
{#snippet body(systems?: System[])}
	<div class="container container--fluid">
		<div class="intro">
			<h1>{params.team}</h1>
			<p>
				{#if systems}
					{systems.length === 1 ? '1 public system' : `${systems.length} public systems`}
				{:else}
					<Skeleton width="10ch" />
				{/if}
			</p>
		</div>

		<Table
			{columns}
			rows={systems ?? []}
			loading={!systems}
			placeholderRows={5}
			rowKey={(system) => system.name}
			label="Systems of {params.team}"
			searchPlaceholder="Search systems or filter by column, e.g. type:Docker"
			compactSearchPlaceholder="Filter by system or task"
			bind:sort
			bind:filters
		>
			{#snippet cell({ row, column, text, href })}
				{#if column.id === 'type'}
					<CellBadge {text} />
				{:else if column.id === 'tasks'}
					<TaskPills taskIds={row.taskIds} limit={3} moreHref={systemPath(row)} />
				{:else if href}
					<Link {href}><Abbreviated {text} /></Link>
				{:else}
					<Abbreviated {text} />
				{/if}
			{/snippet}

			{#snippet placeholderCell({ column, index })}
				{#if column.id === 'type'}
					<Skeleton width={varyingWidth(index, 3, 4.5, 'rem')} height="1.125rem" />
				{:else if column.id === 'tasks'}
					<Skeleton width={varyingWidth(index, 8, 14, 'rem')} height="1.125rem" />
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
		overflow-wrap: anywhere;
	}

	.intro p {
		margin: 0;
		color: var(--color-text-muted);
	}
</style>
