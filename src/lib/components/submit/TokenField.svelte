<!--
	@component
	The participant's token, hidden until revealed, with buttons to reveal and copy it. The token is
	loaded by the first of these clicks (see `CliTokenState`); guests are asked to sign in instead.
-->
<script lang="ts">
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import Icon from '../icons/Icon.svelte';
	import { visibility, visibilityOff } from '../icons/icons.ts';
	import type { CliTokenState } from './cli-token.svelte.ts';

	let {
		token,
		loginHref,
		revealed = $bindable(false)
	}: {
		token: CliTokenState;
		/** Where guests sign in, returning to this page. */
		loginHref: string;
		revealed?: boolean;
	} = $props();

	const MASK = '••••••••••••••••';
	const status = $derived(token.status.kind);
	const shownToken = $derived(
		status === 'loading' ? 'Loading…' : revealed && token.token ? token.token : MASK
	);

	async function toggle() {
		if (revealed) {
			revealed = false;
			return;
		}
		if (await token.request()) revealed = true;
	}
</script>

{#if status === 'signed-out'}
	<p class="token notice">
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `session.loginHref()` resolves it -->
		<a href={loginHref}>Sign in</a> to get your TIRA token.
	</p>
{:else}
	<div class="token" aria-busy={status === 'loading'}>
		<div class="value">
			<small>Your TIRA token</small>
			<code>{shownToken}</code>
		</div>
		<button
			type="button"
			class="reveal"
			aria-label={revealed ? 'Hide token' : 'Show token'}
			aria-pressed={revealed}
			disabled={status === 'loading'}
			onclick={toggle}
		>
			<Icon path={revealed ? visibilityOff : visibility} size={20} />
		</button>
		<LabelledCopyButton value={() => token.request()} label="token" />
	</div>
	{#if token.status.kind === 'failed'}
		<p class="error" role="alert">
			{#if token.status.message}
				TIRA could not create your token. If it keeps failing, report it to the organizers with this
				message: {token.status.message}
			{:else}
				Your token could not be loaded. Try again in a moment.
			{/if}
		</p>
	{/if}
{/if}

<style>
	.token {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.375rem 0.5rem 0.375rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.875rem;
		background: var(--color-surface-low);
	}

	.notice {
		display: block;
		margin: 0;
		padding-block: 0.75rem;
		color: var(--color-text-muted);
	}

	.notice a {
		color: var(--color-primary);
		font-weight: 600;
	}

	.value {
		flex: 1;
		min-width: 0;
	}

	small {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1rem;
	}

	code {
		display: block;
		overflow: hidden;
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.875rem;
		line-height: 1.375rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.reveal {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.25rem;
		height: 2.25rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.reveal:hover:not(:disabled) {
		background: var(--color-primary-tint);
	}

	.reveal:disabled {
		cursor: progress;
	}

	.error {
		margin: 0.375rem 0 0;
		color: var(--color-error);
		font-size: 0.8125rem;
	}
</style>
