<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const task = $derived(data.task);
</script>

<svelte:head>
	<title>{task.name} · TIRA</title>
</svelte:head>

<div class="container">
	<h1>{task.name}</h1>
	<p>{task.description}</p>

	<dl>
		<dt>Host</dt>
		<dd>{task.host}</dd>
		<dt>Submissions</dt>
		<dd>{task.submissions.toLocaleString('en')}</dd>
		<dt>Datasets</dt>
		<dd>{task.datasets.toLocaleString('en')}</dd>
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
	}
</style>
