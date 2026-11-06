<script lang="ts">
	import { TASK_TYPE_LABELS } from '#lib/data/labels.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const task = $derived(data.task);
</script>

<svelte:head>
	<title>{task.name} · TIRA</title>
</svelte:head>

<div class="container">
	<h1>{task.name}</h1>
	{#if task.description}<p>{task.description}</p>{/if}

	<dl>
		{#if task.organizer}
			<dt>Host</dt>
			<dd>{task.organizer.name}</dd>
		{/if}
		{#if task.year}
			<dt>Year</dt>
			<dd>{task.year}</dd>
		{/if}
		<dt>Type</dt>
		<dd>{TASK_TYPE_LABELS[task.type]}</dd>
		{#if task.submissionCount !== undefined}
			<dt>Submissions</dt>
			<dd>{task.submissionCount.toLocaleString('en')}</dd>
		{/if}
		{#if task.datasetCount !== undefined}
			<dt>Datasets</dt>
			<dd>{task.datasetCount.toLocaleString('en')}</dd>
		{/if}
		{#if task.website}
			<dt>Website</dt>
			<dd><a href={task.website} rel="external noopener noreferrer">{task.website}</a></dd>
		{/if}
	</dl>
</div>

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
