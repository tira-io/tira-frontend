<!--
	@component
	The top of the pages that list events and publications: heading, key figures and the tabs that
	lead from one to the other.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import { article, calendar } from '../icons/icons.ts';
	import LinkTabs from '../tabs/LinkTabs.svelte';

	let {
		heading,
		figures,
		intro
	}: {
		heading: string;
		figures: Snippet;
		intro?: string;
	} = $props();

	const tabs = $derived([
		{
			label: 'Events',
			icon: calendar,
			href: resolve('/events'),
			current: page.route.id === '/events'
		},
		{
			label: 'Publications',
			icon: article,
			href: resolve('/events/publications'),
			current: page.route.id === '/events/publications'
		}
	]);
</script>

<header>
	<div class="title">
		<h1>{heading}</h1>
		{@render figures()}
	</div>
	{#if intro}<p>{intro}</p>{/if}
	<LinkTabs label="Events and publications" {tabs} />
</header>

<style>
	header {
		max-width: var(--content-max-width);
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.25rem 1.5rem;
		margin-block: 1rem 0.5rem;
	}

	h1 {
		margin: 0;
		font-size: 1.5rem;
		line-height: 2rem;
	}

	p {
		max-width: 45rem;
		margin: 0 0 0.75rem;
		color: var(--color-text-muted);
	}

	@media (width < 760px) {
		.title {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
