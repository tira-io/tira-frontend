<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		children,
		title
	}: {
		children: Snippet;
		/** Full text as a tooltip, for when the badge is cut off with "…". */
		title?: string;
	} = $props();
</script>

<span class="badge" {title}>{@render children()}</span>

<style>
	.badge {
		display: inline-block;
		box-sizing: border-box;
		/* Never wider than the cell; longer text ends in "…". */
		max-width: 100%;
		padding: 0 0.5rem;
		overflow: hidden;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.375rem;
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.125rem;
		text-overflow: ellipsis;
		white-space: nowrap;
		vertical-align: middle;
	}
</style>
