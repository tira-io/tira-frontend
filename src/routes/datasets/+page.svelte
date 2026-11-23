<script lang="ts">
	import Abbreviated from '#lib/components/abbreviated/Abbreviated.svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { varyingWidth } from '#lib/components/skeleton/skeleton.ts';
	import DatasetDetails from '#lib/components/dataset/DatasetDetails.svelte';
	import DownloadLinks from '#lib/components/dataset/DownloadLinks.svelte';
	import CellBadge from '#lib/components/table/CellBadge.svelte';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column, Filter, SortState } from '#lib/components/table/types.ts';
	import type { Dataset } from '#lib/data/index.ts';
	import { DATASET_VISIBILITY_LABELS } from '#lib/data/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const columns: Column<Dataset>[] = [
		{
			id: 'name',
			label: 'Dataset',
			value: (dataset) => dataset.name,
			width: '28%',
			href: (dataset) => resolve('/datasets/[id]', { id: dataset.id })
		},
		{
			id: 'task',
			label: 'Task',
			value: (dataset) => dataset.task.name,
			width: '26%',
			href: (dataset) => resolve('/tasks/[id]', { id: dataset.task.id })
		},
		{
			id: 'type',
			label: 'Type',
			type: 'enum',
			value: (dataset) => DATASET_VISIBILITY_LABELS[dataset.visibility],
			width: '9rem'
		},
		{ id: 'tira-id', label: 'TIRA ID', value: (dataset) => dataset.id },
		{
			id: 'downloads',
			label: 'Download',
			value: (dataset) =>
				dataset.downloads.map(({ source, part }) => `${source} (${part})`).join(' '),
			width: '14rem',
			sortable: false,
			// On phones the downloads are in the expanded details.
			card: 'hidden'
		}
	];

	let sort: SortState = $state({ columnId: 'name', direction: 'asc' });
	let filters: Filter[] = $state([]);
</script>

<svelte:head>
	<title>Datasets · TIRA</title>
</svelte:head>

{#await data.datasets}
	{@render body()}
{:then datasets}
	{@render body(datasets)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The list, or its loading state when `datasets` is undefined. -->
{#snippet body(datasets?: Dataset[])}
	<div class="container container--fluid">
		<h1>Datasets</h1>

		<Table
			{columns}
			rows={datasets ?? []}
			loading={!datasets}
			rowKey={(dataset) => dataset.id}
			label="Datasets"
			searchPlaceholder="Search datasets or filter by column, e.g. type:Private"
			compactSearchPlaceholder="Filter by dataset name"
			bind:sort
			bind:filters
		>
			{#snippet cell({ row, column, text, href })}
				{#if column.id === 'type'}
					<CellBadge {text} />
				{:else if column.id === 'downloads'}
					{#if row.downloads.length > 0}<DownloadLinks downloads={row.downloads} />{/if}
				{:else if href}
					<Link {href}><Abbreviated {text} /></Link>
				{:else}
					<Abbreviated {text} />
				{/if}
			{/snippet}

			{#snippet placeholderCell({ column, index })}
				{#if column.id === 'type'}
					<Skeleton width={varyingWidth(index, 6, 7, 'rem')} height="1.125rem" />
				{:else if column.id === 'downloads'}
					<!-- Most datasets have no downloads. -->
				{:else}
					<Skeleton width={varyingWidth(index * 4 + column.id.length, 40, 80)} />
				{/if}
			{/snippet}

			{#snippet details({ row })}
				<DatasetDetails dataset={row} />
			{/snippet}
		</Table>
	</div>
{/snippet}

<style>
	h1 {
		margin-block: 1rem 0.5rem;
		font-size: 1.5rem;
		line-height: 2rem;
	}
</style>
