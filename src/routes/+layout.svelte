<script lang="ts">
	import { resolve } from '$app/paths';
	import { invalidateAll } from '$app/navigation';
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
	import { archiveEnabled, dataWasReadFromArchive, rememberSignedIn } from '#lib/data/index.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Guests read from the archive, signed-in users from the live system: when somebody signs in or
	// out elsewhere (or here), or the session check came after the data, everything on the page is
	// loaded again from the other one.
	$effect(() => {
		const kind = session.viewer?.kind;
		if (!archiveEnabled || !kind) return;
		rememberSignedIn(kind === 'user');
		const fromArchive = dataWasReadFromArchive();
		if (fromArchive !== undefined && fromArchive !== (kind === 'guest')) void invalidateAll();
	});

	onMount(() => {
		document.documentElement.dataset.hydrated = '';
		void session.refresh();
	});
</script>

<!-- Shown again, or focused beside another window. -->
<svelte:document onvisibilitychange={() => session.recheck()} />
<svelte:window onfocus={() => session.recheck()} />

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
