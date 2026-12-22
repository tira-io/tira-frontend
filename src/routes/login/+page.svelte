<!--
	Hands over to the backend's sign-in and comes back to `?next=`. Links point here rather than to
	the backend, so they need no request to render and work for every data source.

	Discourse returns to `/login?returned` (see docs/deployment.md), without the page the user came
	from, so that one waits in the tab. Whoever returns without being signed in gets a button instead
	of another redirect, which could go in circles.

	On a development server, the session of a remote backend would never arrive (see
	`local-sign-in.ts`), so the page says so instead of leaving.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { safeReturnPath } from '#lib/data/index.ts';
	import { unreachableSignInHost } from '#lib/session/local-sign-in.ts';
	import {
		forgetReturnPage,
		rememberedReturnPage,
		rememberReturnPage
	} from '#lib/session/return-page.ts';
	import { session } from '#lib/session/session.svelte.ts';

	let status: 'leaving' | 'failed' | 'not-signed-in' | 'local' = $state('leaving');
	let signInHost = $state('');

	function nextPage(): string {
		const next = page.url.searchParams.get('next');
		return next === null
			? (rememberedReturnPage() ?? resolve('/'))
			: safeReturnPath(next, resolve('/'));
	}

	async function open(next: string) {
		forgetReturnPage();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- `next` is a checked path of this site
		await goto(next, { replaceState: true });
	}

	async function arrive() {
		const returned = page.url.searchParams.has('returned');
		if ((await session.refresh()).kind === 'user') await open(nextPage());
		else if (returned) status = 'not-signed-in';
		else await signIn();
	}

	async function signIn() {
		status = 'leaving';
		const next = nextPage();
		try {
			const url = await session.startLogin(next);
			if (url) {
				const unreachable = unreachableSignInHost(url, location.href);
				if (unreachable) {
					signInHost = unreachable;
					status = 'local';
					return;
				}
				rememberReturnPage(next);
				location.replace(url);
				return;
			}
			await session.refresh();
			await open(next);
		} catch (reason) {
			console.error(reason);
			status = 'failed';
		}
	}

	onMount(arrive);
</script>

<svelte:head>
	<title>Sign in · TIRA</title>
</svelte:head>

<div class="container">
	<h1>Sign in</h1>
	{#if status === 'failed'}
		<p role="alert">The sign-in could not be started. Check your connection and try again.</p>
		<button type="button" onclick={signIn}>Try again</button>
	{:else if status === 'not-signed-in'}
		<p role="alert">
			You are not signed in yet. If you are creating an account, continue to complete it.
		</p>
		<button type="button" onclick={signIn}>Continue to sign in</button>
	{:else if status === 'local'}
		<div role="alert">
			<p>
				Signing in does not work on <code>{location.hostname}</code>: the session belongs to
				<code>{signInHost}</code>, and the browser does not send it here.
			</p>
			<p>For local development, you can:</p>
			<ul>
				<li>
					use the demo data, where you are signed in as a demo user: set
					<code>TIRA_DATA_SOURCE=file</code> in <code>.env</code> and restart the server, or
				</li>
				<li>
					take over your session by hand, as described in <code>docs/deployment.md</code> under “Local
					development against the real API”, and reload this page.
				</li>
			</ul>
		</div>
	{:else}
		<p aria-live="polite">Taking you to the sign-in…</p>
	{/if}
</div>

<style>
	.container {
		padding-block: 2rem;
	}
</style>
