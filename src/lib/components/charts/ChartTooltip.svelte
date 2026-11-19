<!--
	@component
	The details of the hovered part of a chart, next to the pointer. `x` and `y` are relative to the
	chart's frame (which must be positioned); the tooltip flips to stay inside it.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		x,
		y,
		frameWidth,
		children
	}: { x: number; y: number; frameWidth: number; children: Snippet } = $props();

	let width = $state(0);
	const left = $derived(x + 12 + width > frameWidth ? Math.max(0, x - 12 - width) : x + 12);
</script>

<div
	class="tooltip"
	role="presentation"
	bind:clientWidth={width}
	style:left="{left}px"
	style:top="{y}px"
>
	{@render children()}
</div>

<style>
	.tooltip {
		position: absolute;
		z-index: 1;
		min-width: 9rem;
		padding: 0.5rem 0.625rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.375rem;
		background: var(--color-surface-raised);
		box-shadow: 0 2px 8px rgb(16 38 74 / 0.14);
		color: var(--color-text);
		font-size: 0.75rem;
		line-height: 1.4;
		white-space: nowrap;
		pointer-events: none;
		transform: translateY(-50%);
	}
</style>
