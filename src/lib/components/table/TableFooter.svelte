<!--
	@component
	The last line of a table: which rows are shown, and the controls that lead to the others.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { text, children }: { text: string; children: Snippet } = $props();
</script>

<div class="footer">
	<span aria-live="polite">{text}</span>
	<span class="controls">{@render children()}</span>
</div>

<style>
	.footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 0.75rem;
		padding: 0.5rem 0.75rem;
		color: var(--color-text-muted);
	}

	.controls {
		display: inline-flex;
		gap: 0.5rem;
		font-weight: 600;
	}

	/* The cards of phones reach the screen edges; the text lines up with them. */
	@media (width < 760px) {
		.footer {
			padding: 0.75rem var(--container-padding);
		}
	}
</style>
