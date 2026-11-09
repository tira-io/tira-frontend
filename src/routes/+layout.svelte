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
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Children mount first, so this marks the moment the page is interactive. End-to-end tests wait
	// for it instead of racing the hydration (see `src/lib/testing/e2e.ts`).
	onMount(() => {
		document.documentElement.dataset.hydrated = '';
	});
</script>

<!-- The page title may still be loading (see `streamed()` in `#lib/data`). -->
{#snippet trail(title?: string, titleLoading = false, failedStatus?: number)}
	{@const status = failedStatus ?? (page.error ? page.status : undefined)}
	{@const items = buildBreadcrumbs({
		pathname: page.url.pathname,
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

<div class="app">
	<SkipLink />
	<Header userName="Jonas" />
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
	<Footer />
</div>

<style>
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
