<script lang="ts">
	import { resolve } from '$app/paths';
	import Link from '#lib/components/link/Link.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const dataset = $derived(data.dataset);
</script>

<svelte:head>
	<title>{dataset.name} · TIRA</title>
</svelte:head>

<div class="container">
	<p class="back"><Link href={resolve('/datasets')}>← All datasets</Link></p>

	<h1>{dataset.name}</h1>

	<dl>
		<dt>Task</dt>
		<dd><Link href={resolve('/tasks/[id]', { id: dataset.taskId })}>{dataset.task}</Link></dd>
		<dt>Type</dt>
		<dd>{dataset.type}</dd>
		<dt>TIRA ID</dt>
		<dd>{dataset.tiraId}</dd>
	</dl>
</div>

<style>
	.back {
		margin-block: 1rem 0;
	}

	h1 {
		margin-block: 0.5rem;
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
