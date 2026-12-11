<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import '@fontsource-variable/figtree';
	import '../app.css';
	import favicon from '#lib/assets/favicon.ico';
	import SkipLink from '#lib/components/layout/SkipLink.svelte';
	import Breadcrumb from '#lib/components/breadcrumb/Breadcrumb.svelte';
	import { buildBreadcrumbs } from '#lib/components/breadcrumb/breadcrumbs.ts';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import NotificationHost from '#lib/components/notification/NotificationHost.svelte';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import { session } from '#lib/session/session.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const embedded = $derived(page.route.id?.startsWith('/embed/') ?? false);
	let framed = $state(false);

	onMount(() => {
		document.documentElement.dataset.hydrated = '';
		framed = window.self !== window.top;
		if (!embedded) void session.refresh();
	});
</script>

<svelte:document onvisibilitychange={() => embedded || session.refreshIfStale()} />

{#snippet trail(title?: string, titleLoading = false, failedStatus?: number)}
	{@const status = failedStatus ?? (page.error ? page.status : undefined)}
	{@const items = buildBreadcrumbs({
		pathname: page.data.breadcrumbPath ?? page.url.pathname,
		home: resolve('/'),
		title,
		titleLoading,
		error: status === undefined ? undefined : `Error ${status}`
	})}
	{#if items.length > 1}
		<Breadcrumb {items} fluid={page.data.fluid} />
	{/if}
{/snippet}

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if embedded}
	{@render children()}
{:else if framed}
	<div class="framed">
		<p>TIRA cannot be shown inside another page.</p>
		<a href={page.url.href} target="_blank" rel="external noopener">Open this page on TIRA</a>
	</div>
{:else}
	<div class="app">
		<SkipLink />
		<Header fluid={page.data.fluid} />
		{#await page.data.breadcrumb}
			{@render trail(undefined, true)}
		{:then title}
			{@render trail(title)}
		{:catch reason}
			{@render trail(undefined, false, errorFromReason(reason).status)}
		{/await}
		<main id="main" tabindex="-1">
			{@render children()}
		</main>
		<Footer fluid={page.data.fluid} />
		<NotificationHost />
	</div>
{/if}

<style>
	.framed {
		display: grid;
		place-content: center;
		gap: 0.5rem;
		min-height: 100dvh;
		padding: 1rem;
		text-align: center;
	}

	.framed p {
		margin: 0;
	}

	.app {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}

	main {
		flex: 1;
	}

	main:focus {
		outline: none;
	}
</style>
