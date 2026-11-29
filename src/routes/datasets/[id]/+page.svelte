<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import type { Dataset } from '#lib/data/index.ts';
	import { DATASET_VISIBILITY_LABELS } from '#lib/data/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	{#await data.dataset}
		<title>Loading dataset · TIRA</title>
	{:then dataset}
		<title>{dataset.name} · TIRA</title>
	{/await}
</svelte:head>

{#await data.dataset}
	{@render body()}
{:then dataset}
	{@render body(dataset)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The dataset, or its loading state when `dataset` is undefined. -->
{#snippet body(dataset?: Dataset)}
	<div class="container" aria-busy={!dataset}>
		{#if !dataset}<p class="sr-only" role="status">Loading dataset…</p>{/if}

		<h1>
			{#if dataset}{dataset.name}{:else}<Skeleton width="20ch" />{/if}
		</h1>

		<dl>
			<dt>Task</dt>
			<dd>
				{#if dataset}
					<Link href={resolve('/tasks/[id]', { id: dataset.task.id })}>{dataset.task.name}</Link>
				{:else}
					<Skeleton width="22ch" />
				{/if}
			</dd>
			<dt>Type</dt>
			<dd>
				{#if dataset}
					{DATASET_VISIBILITY_LABELS[dataset.visibility]}
				{:else}
					<Skeleton width="12ch" />
				{/if}
			</dd>
			<dt>TIRA ID</dt>
			<dd>
				{#if dataset}{dataset.id}{:else}<Skeleton width="36ch" />{/if}
			</dd>
		</dl>
	</div>
{/snippet}

<style>
	h1 {
		margin-block: 1rem 0.5rem;
		font-size: 1.5rem;
		line-height: 2rem;
		overflow-wrap: anywhere;
	}

	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.25rem 1.5rem;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
