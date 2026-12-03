<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import Icon from '../icons/Icon.svelte';

	let {
		label,
		icon,
		trailingIcon,
		href,
		externalHref,
		onclick,
		popovertarget,
		disabled = false,
		variant = 'filled'
	}: {
		label: string;
		icon?: string;
		/** Shown after the label, e.g. an arrow for "Next". */
		trailingIcon?: string;
		href?: ResolvedPathname;
		/** A page on another site, opened in a new tab. Must be an http(s) URL. */
		externalHref?: string;
		onclick?: () => void;
		/** ID of a popover (e.g. a menu) the button opens. Only applies to buttons, not links. */
		popovertarget?: string;
		/** Only applies to buttons, not links. */
		disabled?: boolean;
		/** `danger` is a filled button for actions that remove something, e.g. in a confirmation. */
		variant?: 'filled' | 'outlined' | 'text' | 'danger';
	} = $props();
</script>

{#snippet content()}
	{#if icon}<Icon path={icon} size={20} />{/if}
	{label}
	{#if trailingIcon}<Icon path={trailingIcon} size={20} />{/if}
{/snippet}

{#if href}
	<a class="button {variant}" {href}>{@render content()}</a>
{:else if externalHref}
	<a
		class="button {variant}"
		href={externalHref}
		rel="external noopener noreferrer"
		target="_blank"
	>
		{@render content()}
	</a>
{:else}
	<button type="button" class="button {variant}" {disabled} {onclick} {popovertarget}>
		{@render content()}
	</button>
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

	.button:hover:not(:disabled) {
		background: var(--color-primary-hover);
		box-shadow: 0 1px 4px rgb(16 38 74 / 0.35);
		text-decoration: none;
	}

	.button:disabled {
		background: rgb(26 28 34 / 0.12);
		color: rgb(26 28 34 / 0.38);
		cursor: default;
	}

	.danger {
		background: var(--color-error);
	}

	.danger:hover:not(:disabled) {
		background: var(--color-error);
		box-shadow: 0 1px 4px rgb(186 26 26 / 0.4);
	}

	.outlined {
		border: 1px solid var(--color-outline);
		background: transparent;
		color: var(--color-primary);
	}

	.outlined:hover:not(:disabled) {
		background: var(--color-primary-container);
		box-shadow: none;
	}

	.text {
		background: transparent;
		color: var(--color-primary);
	}

	.text:hover:not(:disabled) {
		background: var(--color-primary-container);
		box-shadow: none;
	}
</style>
