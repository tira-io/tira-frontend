<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { varyingWidth } from '#lib/components/skeleton/skeleton.ts';
	import CellBadge from '#lib/components/table/CellBadge.svelte';
	import type { TaskDataset } from '#lib/data/index.ts';
	import { DATASET_VISIBILITY_LABELS } from '#lib/data/labels.ts';
	import { defaultDatasetId } from '#lib/leaderboard/leaderboard.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const taskId = $derived(page.params.id ?? '');
	const byName = (a: TaskDataset, b: TaskDataset) =>
		a.name.localeCompare(b.name, 'en', { numeric: true });
</script>

{#await data.datasets}
	{@render list()}
{:then datasets}
	{@render list(datasets)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The datasets of the task, or their loading state without `datasets`. -->
{#snippet list(datasets?: TaskDataset[])}
	{@const shown = datasets && defaultDatasetId(datasets)}
	{#if datasets?.length === 0}
		<p class="empty">This task has no datasets yet.</p>
	{:else}
		<ul aria-label="Datasets of this task" aria-busy={!datasets}>
			{#if !datasets}
				{#each { length: 4 }, index (index)}
					<li aria-hidden="true">
						<span class="name"><Skeleton width={varyingWidth(index, 40, 70)} /></span>
						<Skeleton width="5rem" height="1.125rem" />
						<Skeleton width="7rem" />
					</li>
				{/each}
			{:else}
				{#each [...datasets].sort(byName) as dataset (dataset.id)}
					<li>
						<span class="name">{dataset.name}</span>
						<span class="badges">
							{#if dataset.visibility}
								<CellBadge>{DATASET_VISIBILITY_LABELS[dataset.visibility]}</CellBadge>
							{/if}
							{#if dataset.id === shown}<span class="shown">Shown on leaderboard</span>{/if}
						</span>
						<Link
							href={resolve('/tasks/[id]/leaderboard/[dataset]', {
								id: taskId,
								dataset: dataset.id
							})}
						>
							View leaderboard
						</Link>
					</li>
				{/each}
			{/if}
		</ul>
	{/if}
{/snippet}

<style>
	ul {
		max-width: var(--content-max-width);
		margin: 0 0 1.5rem;
		padding: 0;
		overflow: hidden;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		list-style: none;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		padding: 0.75rem 1rem;
		font-size: 0.875rem;
	}

	li + li {
		border-top: 1px solid var(--color-outline-variant);
	}

	.name {
		flex: 1 1 20rem;
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.badges {
		display: inline-flex;
		gap: 0.5rem;
	}

	.shown {
		padding: 0 0.5rem;
		border-radius: 0.375rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.75rem;
		line-height: 1.125rem;
	}

	.empty {
		color: var(--color-text-muted);
	}
</style>
