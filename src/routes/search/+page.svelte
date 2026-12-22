<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import SearchBox from '#lib/components/search/SearchBox.svelte';
	import { SEARCH_KIND_INFO } from '#lib/components/search/search-kinds.ts';
	import SearchResults from '#lib/components/search/SearchResults.svelte';
	import { getSearchService, SEARCH_KINDS } from '#lib/data/index.ts';
	import { wordsOf } from '#lib/text.ts';

	// The page is prerendered without a query, so the URL only counts once it runs in the browser.
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});

	const query = $derived(mounted ? (page.url.searchParams.get('q') ?? '').trim() : '');
	const type = $derived(mounted ? page.url.searchParams.get('type') : null);
	const kind = $derived(SEARCH_KINDS.find((of) => SEARCH_KIND_INFO[of].type === type));
</script>

<svelte:head>
	<title>{query ? `${query} · Search` : 'Search'} · TIRA</title>
</svelte:head>

<div class="container">
	<h1>{query ? `Results for “${query}”` : 'Search'}</h1>
	<!-- On phones, where the header has no room for the field. -->
	<div class="field"><SearchBox {query} service={getSearchService} tone="light" /></div>

	{#if wordsOf(query).length > 0}
		<SearchResults {query} {kind} service={getSearchService} />
	{:else}
		<p>Find tasks, systems and datasets by name, ID, team, organizer or description.</p>
	{/if}
</div>

<style>
	h1 {
		margin-block: 1rem;
		font-size: 1.5rem;
		line-height: 2rem;
		overflow-wrap: anywhere;
	}

	.field {
		display: none;
		margin-bottom: 1rem;
	}

	@media (width < 760px) {
		.field {
			display: block;
		}
	}
</style>
