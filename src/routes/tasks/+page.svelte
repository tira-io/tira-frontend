<script lang="ts">
	import { resolve } from '$app/paths';
	import { add } from '#lib/components/icons/icons.ts';
	import FeaturedList from '#lib/components/featured/FeaturedList.svelte';
	import Link from '#lib/components/link/Link.svelte';
	import StatList from '#lib/components/stats/StatList.svelte';
	import CellBadge from '#lib/components/table/CellBadge.svelte';
	import MutedText from '#lib/components/table/MutedText.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import {
		rememberCount,
		rememberedCount,
		varyingWidth
	} from '#lib/components/skeleton/skeleton.ts';
	import { expectedFeatures, type PlatformStatistics, type Task } from '#lib/data/index.ts';
	import type { PageProps } from './$types';
	import { repeatedPart } from './series.ts';

	type Content = { tasks: Task[]; statistics: PlatformStatistics };

	let { data }: PageProps = $props();

	function countColumn(
		tasks: Task[] | undefined,
		expected: boolean,
		column: { id: string; label: string; width: string; count: (task: Task) => number | undefined }
	): Column<Task>[] {
		const shown = tasks ? tasks.every((task) => column.count(task) !== undefined) : expected;
		if (!shown) return [];
		const { id, label, width, count } = column;
		return [{ id, label, width, type: 'number', value: (task) => count(task) ?? 0 }];
	}

	function columnsFor(tasks?: Task[]): Column<Task>[] {
		return [
			{
				id: 'name',
				label: 'Task',
				value: (task) => task.name,
				searchText: (task) => `${task.name} ${task.description}`,
				href: (task) => resolve('/tasks/[id]', { id: task.id }),
				description: (task) => task.description || undefined,
				// Editions of one task are listed together; after the first, only the year stands out.
				muted: (task, previous) => repeatedPart(task.name, previous?.name)
			},
			...countColumn(tasks, expectedFeatures.submissionCounts, {
				id: 'submissions',
				label: 'Submissions',
				width: '7.5rem',
				count: (task) => task.submissionCount
			}),
			...countColumn(tasks, true, {
				id: 'datasets',
				label: 'Datasets',
				width: '6.5rem',
				count: (task) => task.datasetCount
			}),
			{
				id: 'host',
				label: 'Host',
				type: 'enum',
				value: (task) => task.organizer?.name ?? '–',
				width: '6.5rem'
			}
		];
	}

	function statsFor(statistics?: PlatformStatistics) {
		const showSystems = statistics
			? statistics.publicSystemCount !== undefined
			: expectedFeatures.publicSystemCount;
		return [
			{ value: statistics?.taskCount ?? 0, label: 'tasks' },
			...(showSystems
				? [
						{
							value: statistics?.publicSystemCount ?? 0,
							label: 'systems',
							qualifier: 'public ',
							href: resolve('/systems')
						}
					]
				: []),
			{ value: statistics?.datasetCount ?? 0, label: 'datasets', href: resolve('/datasets') }
		];
	}

	function featuredFor(tasks: Task[]) {
		return tasks
			.filter((task) => task.featured)
			.map(({ id, name, description }) => ({
				id,
				name,
				description,
				href: resolve('/tasks/[id]', { id })
			}));
	}

	const featuredPlaceholders = rememberedCount('featured-tasks', 6);
	$effect(() => {
		Promise.resolve(data.content).then(
			({ tasks }) => rememberCount('featured-tasks', featuredFor(tasks).length),
			() => {}
		);
	});

	let sort: SortState = $state({ columnId: 'name', direction: 'asc' });
	let filters: Filter[] = $state([]);
	let notice = $state('');
</script>

<svelte:head>
	<title>Tasks · TIRA</title>
</svelte:head>

{#await data.content}
	{@render body()}
{:then content}
	{@render body(content)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

{#snippet body(content?: Content)}
	{@const featured = content ? featuredFor(content.tasks) : []}
	<div class="container container--fluid">
		<div class="intro">
			<h1>Tasks</h1>
			<StatList items={statsFor(content?.statistics)} loading={!content} />
		</div>

		<div class="layout">
			{#if content ? featured.length > 0 : expectedFeatures.featuredTasks && featuredPlaceholders > 0}
				<div class="featured">
					<FeaturedList
						heading="Featured tasks"
						items={featured}
						loading={!content}
						placeholders={featuredPlaceholders}
					/>
				</div>
			{/if}

			<div class="all">
				<h2>All tasks</h2>

				<Table
					columns={columnsFor(content?.tasks)}
					rows={content?.tasks ?? []}
					loading={!content}
					rowKey={(task) => task.id}
					label="Tasks"
					searchPlaceholder="Search tasks or filter by column, e.g. submissions:>100"
					compactSearchPlaceholder="Filter by task name"
					action={{
						label: 'New task',
						icon: add,
						onclick: () => (notice = 'Creating tasks is not implemented yet.')
					}}
					bind:sort
					bind:filters
				>
					{#snippet cell({ row, column, text, href, muted })}
						{#if column.id === 'name'}
							<strong class="name">
								{#if href}
									<Link {href}><MutedText text={row.name} {muted} /></Link>
								{:else}
									<MutedText text={row.name} {muted} />
								{/if}
							</strong>
							{#if row.description}<span class="description">{row.description}</span>{/if}
						{:else if column.id === 'host'}
							<CellBadge title={text}>{text}</CellBadge>
						{:else}
							{text}
						{/if}
					{/snippet}

					{#snippet placeholderCell({ column, index })}
						{#if column.id === 'name'}
							<Skeleton width={varyingWidth(index, 14, 30)} />
							<span class="description"><Skeleton width={varyingWidth(index + 5, 20, 45)} /></span>
						{:else if column.id === 'host'}
							<Skeleton width={varyingWidth(index, 2.5, 4, 'rem')} height="1.125rem" />
						{:else}
							<Skeleton width={varyingWidth(index, 2, 4, 'ch')} />
						{/if}
					{/snippet}
				</Table>

				<p class="notice" role="status">{notice}</p>
			</div>
		</div>
	</div>
{/snippet}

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

	/* The featured cards end where the table ends. */
	.layout {
		max-width: var(--content-max-width);
	}

	/* On large screens the featured tasks become a list next to the table. */
	@media (width >= 1600px) {
		.layout {
			display: grid;
			grid-template-columns: minmax(0, var(--content-max-width)) minmax(18rem, 26rem);
			align-items: start;
			column-gap: 2rem;
			max-width: none;
		}

		.featured {
			grid-area: 1 / 2;
		}

		.all {
			grid-area: 1 / 1;
		}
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
