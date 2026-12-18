<!--
	@component
	The main cell of a row in a table that wraps its text: a linked title with a line of detail below.
-->
<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import Link from '../link/Link.svelte';

	let {
		text,
		href,
		externalHref,
		detail
	}: {
		text: string;
		href?: ResolvedPathname;
		/** A page on another site, opened in a new tab. Must be an http(s) URL. */
		externalHref?: string;
		detail?: string;
	} = $props();
</script>

<strong>
	{#if href}
		<Link {href}>{text}</Link>
	{:else if externalHref}
		<a href={externalHref} target="_blank" rel="external noopener noreferrer">{text}</a>
	{:else}
		{text}
	{/if}
</strong>
{#if detail}<span class="detail">{detail}</span>{/if}

<style>
	strong {
		font-weight: 600;
	}

	.detail {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 400;
		line-height: 1.25rem;
	}
</style>
