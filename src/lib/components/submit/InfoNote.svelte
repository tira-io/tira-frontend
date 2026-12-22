<!--
	@component
	A tinted note with an info icon, an optional title and optional links below the text.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { info } from '../icons/icons.ts';

	let {
		title,
		text,
		links = []
	}: {
		title?: string;
		text: string;
		/** With `onclick`, a page of this app, opened in this tab; without, another site. */
		links?: { label: string; href: string; onclick?: () => void }[];
	} = $props();
</script>

<div class="note">
	<Icon path={info} size={22} />
	<div>
		{#if title}<strong>{title}</strong>{/if}
		<p>{text}</p>
		{#if links.length > 0}
			<div class="links">
				{#each links as link (link.href)}
					{#if link.onclick}
						<!-- The owner passes a resolved path. -->
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
						<a href={link.href} onclick={link.onclick}>{link.label}</a>
					{:else}
						<a href={link.href} target="_blank" rel="external noopener noreferrer">{link.label}</a>
					{/if}
				{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.note {
		display: flex;
		gap: 0.625rem;
		padding: 0.625rem 0.875rem;
		border-radius: 0.875rem;
		font-size: 0.9rem;
		line-height: 1.35rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.note > :global(svg) {
		flex: none;
		margin-block-start: 0.125rem;
	}

	strong {
		display: block;
	}

	p {
		margin: 0;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.125rem;
		margin-block-start: 0.375rem;
	}

	a {
		color: inherit;
		font-weight: 650;
		text-decoration: underline;
	}
</style>
