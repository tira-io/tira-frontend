<!--
	@component
	A round button that only shows an icon, for compact actions such as those on a table row. The
	label names the action for assistive technology and shows as a tooltip; name the object too
	("Edit Touché 2025"), since several such buttons share a page.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';

	let {
		label,
		icon,
		onclick,
		externalHref,
		disabled = false,
		tone = 'default'
	}: {
		label: string;
		icon: string;
		onclick?: () => void;
		/** Makes it a link that opens in a new tab, e.g. a download. Must be an http(s) URL. */
		externalHref?: string;
		disabled?: boolean;
		/** `danger` for actions that remove something. */
		tone?: 'default' | 'danger';
	} = $props();
</script>

{#if externalHref}
	<a
		class="icon-button {tone}"
		href={externalHref}
		aria-label={label}
		title={label}
		rel="external noopener noreferrer"
		target="_blank"
	>
		<Icon path={icon} size={20} />
	</a>
{:else}
	<button
		type="button"
		class="icon-button {tone}"
		aria-label={label}
		title={label}
		{disabled}
		{onclick}
	>
		<Icon path={icon} size={20} />
	</button>
{/if}

<style>
	.icon-button {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.25rem;
		height: 2.25rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.icon-button:hover:not(:disabled) {
		background: var(--color-primary-tint);
		color: var(--color-primary);
	}

	.danger:hover:not(:disabled) {
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.icon-button:disabled {
		color: rgb(26 28 34 / 0.38);
		cursor: default;
	}
</style>
