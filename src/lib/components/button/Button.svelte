<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import Icon from '../icons/Icon.svelte';

	let {
		label,
		icon,
		href,
		onclick
	}: {
		label: string;
		icon?: string;
		href?: ResolvedPathname;
		onclick?: () => void;
	} = $props();
</script>

{#snippet content()}
	{#if icon}<Icon path={icon} size={20} />{/if}
	{label}
{/snippet}

{#if href}
	<a class="button" {href}>{@render content()}</a>
{:else}
	<button type="button" class="button" {onclick}>{@render content()}</button>
{/if}

<style>
	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		height: 2.25rem;
		padding: 0 1.125rem 0 0.875rem;
		border: 0;
		border-radius: 1.125rem;
		background: var(--color-primary);
		color: var(--color-on-dark);
		font: inherit;
		font-size: 0.875rem;
		font-weight: 600;
		white-space: nowrap;
		cursor: pointer;
	}

	.button:hover {
		background: var(--color-primary-hover);
		box-shadow: 0 1px 4px rgb(16 38 74 / 0.35);
		text-decoration: none;
	}
</style>
