<script lang="ts">
	import { resolve } from '$app/paths';
	import { add } from '#lib/components/icons/icons.ts';
	import FeaturedList from '#lib/components/featured/FeaturedList.svelte';
	import Link from '#lib/components/link/Link.svelte';
	import StatList from '#lib/components/stats/StatList.svelte';
	import CellBadge from '#lib/components/table/CellBadge.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import { datasets } from '#lib/sample-data/datasets.ts';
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

	const stats = [
		{ value: tasks.length, label: 'tasks' },
		{
			value: tasks.reduce((sum, task) => sum + task.submissions, 0),
			label: 'systems',
			qualifier: 'public ',
			href: resolve('/datasets')
		},
		{ value: datasets.length, label: 'datasets', href: resolve('/datasets') }
	];

	const featured = tasks
		.filter((task) => task.featured)
		.map(({ id, name, description }) => ({
			id,
			name,
			description,
			href: resolve('/tasks/[id]', { id })
		}));

	let sort: SortState = $state({ columnId: 'name', direction: 'asc' });
	let filters: Filter[] = $state([]);
	let notice = $state('');
</script>

<svelte:head>
	<title>Tasks · TIRA</title>
</svelte:head>

<div class="container container--fluid">
	<div class="intro">
		<h1>Tasks</h1>
		<StatList items={stats} />
	</div>

	<FeaturedList heading="Featured tasks" items={featured} />

	<h2>All tasks</h2>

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
	.intro {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
		margin-block: 1rem 0.5rem;
	}

	h1 {
		margin: 0;
		font-size: 1.5rem;
		line-height: 2rem;
	}

	h2 {
		margin-block: 1rem 0.5rem;
		font-size: 1rem;
		line-height: 1.5rem;
	}

	@media (width < 760px) {
		.intro {
			display: block;
		}

		.intro :global(.stats) {
			margin-top: 0.75rem;
		}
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
