<!--
	The forum is the TIRA Discourse at forum.tira.io; this path only forwards there, for old links and
	bookmarks. The header links to the forum directly.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { FORUM_URL } from '#lib/links.ts';

	onMount(() => location.replace(FORUM_URL));
</script>

<svelte:head>
	<title>Forum · TIRA</title>
	<meta http-equiv="refresh" content="0; url={FORUM_URL}" />
</svelte:head>

<div class="container">
	<h1>Forum</h1>
	<p>Taking you to the forum at <a href={FORUM_URL} rel="external">{FORUM_URL}</a>…</p>
</div>

<style>
	.container {
		padding-block: 2rem;
	}
</style>
