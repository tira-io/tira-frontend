<script lang="ts">
	import Abbreviated from '../abbreviated/Abbreviated.svelte';

	let { text }: { text: string } = $props();
</script>

<!-- Never wider than the cell; longer text is shortened in the middle, the full text is the tooltip. -->
<span class="badge"><Abbreviated {text} /></span>

<style>
	.badge {
		display: inline-flex;
		box-sizing: border-box;
		max-width: 100%;
		padding: 0 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.375rem;
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.125rem;
		vertical-align: top;
	}
</style>
