<!--
	@component
	The Submit button of a task, depending on how the viewer can submit (`SubmitAccessStatus`):
	guests are sent to sign in; a user with one team opens the wizard for it; with several, a menu
	asks which team to submit as; a user without a team on a task that requires one registers.
-->
<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import Button from '../button/Button.svelte';
	import { expandMore, groups, refresh, upload } from '../icons/icons.ts';
	import type { SubmitAccessStatus } from './submit-access.svelte.ts';

	let {
		status,
		loginHref,
		onsubmit,
		onregister,
		onretry
	}: {
		status: SubmitAccessStatus;
		/** Where guests sign in, returning to this page. Built with `resolve()`. */
		loginHref: string;
		/** Opens the submit wizard for the team. */
		onsubmit: (teamId: string) => void;
		onregister: () => void;
		onretry: () => void;
	} = $props();

	const id = $props.id();
	let anchor: HTMLSpanElement | undefined = $state();
	let menu: HTMLDivElement | undefined = $state();
	let position = $state({ top: 0, right: 0 });

	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !anchor) return;
		const rect = anchor.getBoundingClientRect();
		const widest = window.innerWidth - (menu?.offsetWidth ?? 0) - 8;
		position = {
			top: rect.bottom + 4,
			right: Math.max(8, Math.min(window.innerWidth - rect.right, widest))
		};
	}

	function choose(teamId: string) {
		menu?.hidePopover();
		onsubmit(teamId);
	}
</script>

{#if status.kind === 'loading'}
	<Button label="Submit" icon={upload} disabled />
{:else if status.kind === 'failed'}
	<Button label="Check teams again" icon={refresh} variant="outlined" onclick={onretry} />
{:else if status.kind === 'signed-out'}
	<Button label="Submit" icon={upload} href={loginHref as ResolvedPathname} />
{:else if status.kind === 'register'}
	<Button label="Register" icon={groups} onclick={onregister} />
{:else if status.teamIds.length === 1}
	<Button label="Submit" icon={upload} onclick={() => onsubmit(status.teamIds[0])} />
{:else}
	<span bind:this={anchor} class="anchor">
		<Button label="Submit" icon={upload} trailingIcon={expandMore} popovertarget={id} />
	</span>
	<div
		bind:this={menu}
		{id}
		popover="auto"
		class="menu"
		style:top="{position.top}px"
		style:right="{position.right}px"
		ontoggle={place}
	>
		<ul aria-label="Teams">
			{#each status.teamIds as teamId (teamId)}
				<li>
					<button type="button" onclick={() => choose(teamId)}>Submit as {teamId}</button>
				</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.anchor {
		display: inline-flex;
	}

	.menu {
		position: fixed;
		inset: auto;
		width: max-content;
		max-width: min(20rem, calc(100vw - 1rem));
		margin: 0;
		padding: 0.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: 0 4px 16px rgb(16 38 74 / 0.18);
		font-size: 0.875rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li button {
		display: block;
		width: 100%;
		padding: 0.5rem 0.75rem;
		border: 0;
		border-radius: 0.375rem;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	li button:hover,
	li button:focus-visible {
		background: var(--color-primary-container);
	}
</style>
