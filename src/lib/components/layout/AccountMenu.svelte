<!--
	@component
	The account area of the header: a placeholder while the viewer loads, "Sign in" for guests, and
	for a signed-in user their avatar, which opens a menu with their name, the number of their teams and "Sign out".
-->
<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { tick } from 'svelte';
	import type { Viewer } from '#lib/data/index.ts';
	import { MY_GROUPS_URL } from '../../links.ts';
	import { belowRightEdge } from '../popover/position.ts';

	let {
		viewer,
		loginHref,
		apiKeysHref,
		onlogout
	}: {
		/** `undefined` while loading. */
		viewer: Viewer | undefined;
		loginHref: () => string;
		/** The page of the API keys; without it, the menu has no entry for it (the demo has no sign-in). */
		apiKeysHref?: ResolvedPathname;
		/** Ends the session; rejects if that failed. */
		onlogout: () => Promise<void>;
	} = $props();

	const id = $props.id();
	let button: HTMLButtonElement | undefined = $state();
	let panel: HTMLDivElement | undefined = $state();
	let signInLink: HTMLAnchorElement | undefined = $state();
	let position = $state({ top: 0, right: 0 });
	let busy = $state(false);
	let error = $state('');

	const name = $derived(
		viewer?.kind === 'user' ? (viewer.displayName ?? viewer.username) : undefined
	);
	const initials = $derived(
		(name ?? '')
			.split(/[\s._-]+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part.charAt(0).toUpperCase())
			.join('')
	);

	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !button) return;
		position = belowRightEdge(button, { panel, gapPx: 8 });
		error = '';
	}

	async function signOut() {
		busy = true;
		error = '';
		try {
			await onlogout();
			panel?.hidePopover();
			await tick();
			signInLink?.focus();
		} catch (reason) {
			console.error(reason);
			error = 'Signing out failed. Try again.';
		} finally {
			busy = false;
		}
	}
</script>

{#if viewer === undefined}
	<span class="avatar placeholder" aria-hidden="true"></span>
{:else if viewer.kind === 'guest'}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `session.loginHref()` resolves it -->
	<a bind:this={signInLink} class="sign-in" href={loginHref()}>Sign in</a>
{:else}
	<button
		bind:this={button}
		type="button"
		class="avatar"
		popovertarget={id}
		aria-label="Account menu for {name}"
	>
		{#if viewer.avatarUrl}
			<img src={viewer.avatarUrl} alt="" width="40" height="40" />
		{:else}
			{initials}
		{/if}
	</button>

	<div
		bind:this={panel}
		{id}
		popover="auto"
		class="panel"
		style:top="{position.top}px"
		style:right="{position.right}px"
		ontoggle={place}
	>
		<p class="name">{name}</p>
		{#if name !== viewer.username}<p class="username">{viewer.username}</p>{/if}
		{#if viewer.admin}<p class="role">Administrator</p>{/if}

		{#if viewer.teams.length > 0}
			<p class="label">
				{viewer.teams.length}
				{viewer.teams.length === 1 ? 'team' : 'teams'}
				·
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an external page of the forum -->
				<a href={MY_GROUPS_URL}>View</a>
			</p>
		{/if}

		{#if apiKeysHref}<a class="item" href={apiKeysHref}>Your API keys</a>{/if}

		<button type="button" class="sign-out" disabled={busy} onclick={signOut}>
			{busy ? 'Signing out…' : 'Sign out'}
		</button>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
	</div>
{/if}

<style>
	.avatar {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: 50%;
		background: var(--color-accent-on-dark);
		color: var(--color-primary-dark);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	.avatar img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.placeholder {
		background: rgb(255 255 255 / 0.12);
		cursor: default;
	}

	.sign-in {
		flex: none;
		padding: 0.5rem 1rem;
		border: 1px solid rgb(255 255 255 / 0.35);
		border-radius: 0.83rem;
		color: var(--color-on-dark);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}

	.sign-in:hover {
		background: rgb(255 255 255 / 0.07);
	}

	.panel {
		position: fixed;
		inset: auto;
		width: min(16rem, calc(100vw - 1rem));
		margin: 0;
		padding: 0.75rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: var(--shadow-popup);
		font-size: 0.875rem;
	}

	p {
		margin: 0;
	}

	.name {
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.username,
	.role,
	.label {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		overflow-wrap: anywhere;
	}

	.label {
		margin-top: 0.75rem;
		font-weight: 600;
	}

	.label a {
		color: var(--color-primary);
	}

	.item {
		display: block;
		margin-top: 0.75rem;
		padding: 0.5rem;
		border-top: 1px solid var(--color-outline-variant);
		color: var(--color-primary);
		font-weight: 600;
		text-decoration: none;
	}

	.item:hover,
	.item:focus-visible {
		background: var(--color-primary-container);
	}

	.item + .sign-out {
		margin-top: 0;
		border-top: 0;
	}

	.sign-out {
		width: 100%;
		margin-top: 0.75rem;
		padding: 0.5rem;
		border: 0;
		border-top: 1px solid var(--color-outline-variant);
		border-radius: 0 0 0.375rem 0.375rem;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-weight: 600;
		text-align: start;
		cursor: pointer;
	}

	.sign-out:hover:not(:disabled),
	.sign-out:focus-visible {
		background: var(--color-primary-container);
	}

	.sign-out:disabled {
		cursor: progress;
	}

	.error {
		margin-top: 0.5rem;
		color: var(--color-error);
	}

	@media (width < 760px) {
		.avatar {
			width: 2.25rem;
			height: 2.25rem;
		}
	}
</style>
