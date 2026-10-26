<script lang="ts">
	import '@fontsource-variable/figtree';
	import '../app.css';
	import favicon from '#lib/assets/favicon.ico';
	import SkipLink from '#lib/components/layout/SkipLink.svelte';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="app">
	<SkipLink />
	<Header userName="Jonas" />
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
