<!--
	@component
	Events as short links, e.g. "PAN 2026" for those a publication relates to.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { TiraEvent } from '#lib/data/index.ts';
	import { shortName } from '#lib/events/events.ts';
	import Link from '../link/Link.svelte';

	let { events }: { events: readonly TiraEvent[] } = $props();
</script>

<span class="pills">
	{#each events as event (event.id)}
		<Link href={resolve('/events/[id]', { id: event.id })} title={event.name}>
			{shortName(event)}
		</Link>
	{/each}
</span>

<style>
	.pills {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}

	.pills :global(a) {
		padding: 0 0.5rem;
		border-radius: 0.375rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.25rem;
		text-decoration: none;
		white-space: nowrap;
	}

	.pills :global(a:hover) {
		background: var(--color-primary);
		color: var(--color-on-dark);
	}
</style>
