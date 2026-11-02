<script lang="ts">
	import { resolve } from '$app/paths';
	import { add } from '#lib/components/icons/icons.ts';
	import Link from '#lib/components/link/Link.svelte';
	import CellBadge from '#lib/components/table/CellBadge.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import { tasks, type Task } from '#lib/sample-data/tasks.ts';

	const columns: Column<Task>[] = [
		{
			id: 'name',
			label: 'Task',
			value: (task) => task.name,
			searchText: (task) => `${task.name} ${task.description}`,
			href: (task) => resolve('/tasks/[id]', { id: task.id })
		},
		{
			id: 'submissions',
			label: 'Submissions',
			type: 'number',
			value: (task) => task.submissions,
			width: '7.5rem'
		},
		{
			id: 'datasets',
			label: 'Datasets',
			type: 'number',
			value: (task) => task.datasets,
			width: '6.5rem'
		},
		{ id: 'host', label: 'Host', type: 'enum', value: (task) => task.host, width: '6.5rem' }
	];

	let sort: SortState = $state({ columnId: 'name', direction: 'asc' });
	let filters: Filter[] = $state([]);
	let notice = $state('');
</script>

<svelte:head>
	<title>Tasks · TIRA</title>
</svelte:head>

<div class="container container--fluid">
	<h1>Tasks</h1>

	<Table
		{columns}
		rows={tasks}
		rowKey={(task) => task.id}
		label="Tasks"
		searchPlaceholder="Search tasks or filter by column, e.g. submissions:>100"
		action={{
			label: 'New task',
			icon: add,
			onclick: () => (notice = 'Creating tasks is not implemented yet.')
		}}
		bind:sort
		bind:filters
	>
		{#snippet cell({ row, column, text, href })}
			{#if column.id === 'name'}
				<strong class="name">
					{#if href}<Link {href}>{row.name}</Link>{:else}{row.name}{/if}
				</strong>
				<span class="description">{row.description}</span>
			{:else if column.id === 'host'}
				<CellBadge>{text}</CellBadge>
			{:else}
				{text}
			{/if}
		{/snippet}
	</Table>

	<p class="notice" role="status">{notice}</p>
</div>

<style>
	h1 {
		margin-block: 1rem 0.5rem;
		font-size: 1.5rem;
		line-height: 2rem;
	}

	.name {
		font-weight: 600;
	}

	.description {
		margin-left: 0.5rem;
		color: var(--color-text-muted);
	}

	.notice {
		min-height: 1.5rem;
		margin-block: 0.5rem 0;
		color: var(--color-text-muted);
	}
</style>
