<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { expectedFeatures, type Task } from '#lib/data/index.ts';
	import { TASK_TYPE_LABELS } from '#lib/data/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	{#await data.task}
		<title>Loading task · TIRA</title>
	{:then task}
		<title>{task.name} · TIRA</title>
	{/await}
</svelte:head>

{#await data.task}
	{@render body()}
{:then task}
	{@render body(task)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The task, or its loading state when `task` is undefined. -->
{#snippet body(task?: Task)}
	<div class="container" aria-busy={!task}>
		{#if !task}<p class="sr-only" role="status">Loading task…</p>{/if}

		<h1>
			{#if task}{task.name}{:else}<Skeleton width="16ch" />{/if}
		</h1>
		{#if !task}
			<p><Skeleton width="min(36rem, 90%)" /></p>
		{:else if task.description}
			<p>{task.description}</p>
		{/if}

		<dl>
			{#if !task || task.organizer}
				<dt>Host</dt>
				<dd>
					{#if task?.organizer}{task.organizer.name}{:else}<Skeleton width="6ch" />{/if}
				</dd>
			{/if}
			{#if !task || task.year}
				<dt>Year</dt>
				<dd>
					{#if task}{task.year}{:else}<Skeleton width="4ch" />{/if}
				</dd>
			{/if}
			<dt>Type</dt>
			<dd>
				{#if task}{TASK_TYPE_LABELS[task.type]}{:else}<Skeleton width="10ch" />{/if}
			</dd>
			{#if task ? task.submissionCount !== undefined : expectedFeatures.submissionCounts}
				<dt>Submissions</dt>
				<dd>
					{#if task}{task.submissionCount?.toLocaleString('en')}{:else}<Skeleton width="3ch" />{/if}
				</dd>
			{/if}
			{#if !task || task.datasetCount !== undefined}
				<dt>Datasets</dt>
				<dd>
					{#if task}{task.datasetCount?.toLocaleString('en')}{:else}<Skeleton width="2ch" />{/if}
				</dd>
			{/if}
			{#if !task || task.website}
				<dt>Website</dt>
				<dd>
					{#if task}
						<a href={task.website} rel="external noopener noreferrer">{task.website}</a>
					{:else}
						<Skeleton width="20ch" />
					{/if}
				</dd>
			{/if}
		</dl>
	</div>
{/snippet}

<style>
	h1 {
		margin-block: 1rem 0.5rem;
		font-size: 1.5rem;
		line-height: 2rem;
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
