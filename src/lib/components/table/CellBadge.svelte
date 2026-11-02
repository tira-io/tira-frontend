<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<span class="badge">{@render children()}</span>

<style>
	.badge {
		display: inline-block;
		padding: 0 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.375rem;
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.125rem;
	}
</style>
