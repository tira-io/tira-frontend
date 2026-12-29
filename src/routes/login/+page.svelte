<!--
	Hands over to the backend's sign-in and leads to `?next=` afterwards. Links point here rather than
	to the backend, so they need no request to render and work for every data source.

	The backend returns here with `?code=…&state=…` (see `session-service.ts`), without the page the
	user came from, so that one waits in the tab (`pending-login.ts`). Whoever returns without being
	signed in gets a button instead of another redirect, which could go in circles.

	The live system does not return to a development server (`local-sign-in.ts`), so the page says so
	first, and only leaves if the user wants to try the sign-in anyway.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { DataSourceError, safeReturnPath, type LoginProvider } from '#lib/data/index.ts';
	import { unreachableSignInHost } from '#lib/session/local-sign-in.ts';
	import { rememberLogin, takeReturnPage } from '#lib/session/pending-login.ts';
	import { session } from '#lib/session/session.svelte.ts';

	let status: 'working' | 'choose' | 'unavailable' | 'incomplete' | 'failed' | 'local' =
		$state('working');
	let providers: readonly LoginProvider[] = $state.raw([]);
	/** The provider that does not return to this page, and the host of its sign-in. */
	let remote: { provider: LoginProvider; host: string } | undefined = $state.raw();
	/** The page to open after signing in, a checked path of this site. */
	let next: string = resolve('/');

	async function arrive() {
		const { searchParams } = page.url;
		const code = searchParams.get('code');
		if (code !== null) return completeLogin(code, searchParams.get('state'));

		next = safeReturnPath(searchParams.get('next'), next);
		if ((await session.refresh()).kind === 'user') await openNext();
		else await signIn();
	}

	async function openNext() {
		await goto(next, { replaceState: true });
	}

	async function completeLogin(code: string, state: string | null) {
		const returnPage = takeReturnPage(state);
		if (returnPage !== undefined) {
			next = returnPage;
			try {
				if ((await session.completeLogin(code)).kind === 'user') return await openNext();
				status = 'incomplete';
			} catch (reason) {
				const expired = reason instanceof DataSourceError && reason.kind === 'unauthorized';
				if (!expired) console.error(reason);
				status = expired ? 'incomplete' : 'failed';
			}
		} else {
			status = 'incomplete';
		}
		// The code has had its use, so it does not stay in the address and the history.
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- `loginHref` has resolved it
		await goto(session.loginHref(next), { replaceState: true });
	}

	/** Signs in at once if there is only one way to. */
	async function signIn() {
		status = 'working';
		try {
			providers = await session.loginProviders();
			if (providers.length === 1) await signInWith(providers[0]);
			else status = providers.length > 0 ? 'choose' : 'unavailable';
		} catch (reason) {
			console.error(reason);
			status = 'failed';
		}
	}

	/** @param leaveAnyway Opens the sign-in even if it does not return to this page. */
	async function signInWith(provider: LoginProvider, { leaveAnyway = false } = {}) {
		status = 'working';
		try {
			const state = crypto.randomUUID();
			const url = await session.startLogin(provider.id, state);
			if (!url) {
				await session.refresh();
				return await openNext();
			}
			const host = unreachableSignInHost(url, location.href);
			if (host && !leaveAnyway) {
				remote = { provider, host };
				status = 'local';
				return;
			}
			rememberLogin({ state, returnTo: next });
			location.replace(url);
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
		<p role="alert">
			The sign-in did not work. Check your connection, and that your browser allows this site to
			store data.
		</p>
		<button type="button" onclick={signIn}>Try again</button>
	{:else if status === 'incomplete'}
		<p role="alert">
			You are not signed in yet: the sign-in has expired, or it was started in another tab. If you
			have just created an account, you can sign in with it now.
		</p>
		<button type="button" onclick={signIn}>Sign in again</button>
	{:else if status === 'choose'}
		<p>Choose the account to sign in with:</p>
		<ul class="providers">
			{#each providers as provider (provider.id)}
				<li>
					<button type="button" onclick={() => signInWith(provider)}>
						Sign in with {provider.name}
					</button>
				</li>
			{/each}
		</ul>
	{:else if status === 'unavailable'}
		<p role="alert">This TIRA server offers no way to sign in.</p>
	{:else if status === 'local' && remote}
		{@const { provider, host } = remote}
		<div role="alert">
			<p>
				Signing in does not work on <code>{location.hostname}</code>: after signing in,
				<code>{host}</code> returns to its own website and not to this one.
			</p>
			<p>For local development, you can:</p>
			<ul>
				<li>
					use the demo data, where you are signed in as a demo user: set
					<code>TIRA_DATA_SOURCE=file</code> in <code>.env</code> and restart the server, or
				</li>
				<li>
					take over your sign-in by hand, as described in <code>docs/deployment.md</code> under “Local
					development against the real API”, and reload this page.
				</li>
			</ul>
			<p>
				To try the sign-in itself, you can open it anyway. You will end up on the other website and
				stay signed out here.
			</p>
		</div>
		<button type="button" onclick={() => signInWith(provider, { leaveAnyway: true })}>
			Sign in anyway
		</button>
	{:else}
		<p aria-live="polite">Signing you in…</p>
	{/if}
</div>

<style>
	.container {
		padding-block: 2rem;
	}

	.providers {
		display: grid;
		gap: 0.5rem;
		justify-items: start;
		padding: 0;
		list-style: none;
	}
</style>
