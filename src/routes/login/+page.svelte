<!--
	Hands over to the backend's sign-in and comes back to `?next=`. Links point here rather than to
	the backend, so they need no request to render and work for every data source.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { safeReturnPath } from '#lib/data/index.ts';
	import { session } from '#lib/session/session.svelte.ts';

	let failed = $state(false);

	async function signIn() {
		failed = false;
		const next = safeReturnPath(page.url.searchParams.get('next'), resolve('/'));
		try {
			const url = await session.startLogin(next);
			if (url) {
				location.replace(url);
				return;
			}
			await session.refresh();
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- `next` is a checked path of this site
			await goto(next, { replaceState: true });
		} catch (reason) {
			console.error(reason);
			failed = true;
		}
	}

	onMount(signIn);
</script>

<svelte:head>
	<title>Sign in · TIRA</title>
</svelte:head>

<div class="container">
	<h1>Sign in</h1>
	{#if failed}
		<p role="alert">The sign-in could not be started. Check your connection and try again.</p>
		<button type="button" onclick={signIn}>Try again</button>
	{:else}
		<p aria-live="polite">Taking you to the sign-in…</p>
	{/if}
</div>

<style>
	.container {
		padding-block: 2rem;
	}
</style>
