<!--
	@component
	Asks before an API key is revoked or a session ended: neither can be undone. `confirm` does it and
	rejects if that fails; the dialog then shows why and stays open.
-->
<script lang="ts">
	import Button from '#lib/components/button/Button.svelte';
	import Modal from '#lib/components/modal/Modal.svelte';
	import { describeFailure } from '#lib/components/admin/failure.ts';
	import type { ApiKey } from '#lib/data/api-key-service.ts';
	import { formatDateTime } from '#lib/format.ts';

	let {
		token,
		confirm,
		oncancel
	}: {
		token: ApiKey;
		confirm: () => Promise<void>;
		oncancel: () => void;
	} = $props();

	let busy = $state(false);
	let failure: string | undefined = $state();

	const session = $derived(token.kind === 'session');
	const action = $derived(
		session ? (token.current ? 'Sign out here' : 'End session') : 'Revoke key'
	);

	async function run() {
		busy = true;
		failure = undefined;
		try {
			await confirm();
		} catch (reason) {
			failure = describeFailure(reason);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet footer()}
	<Button label="Cancel" variant="text" disabled={busy} onclick={oncancel} />
	<span class="spacer"></span>
	<Button label={action} variant="danger" disabled={busy} onclick={run} />
{/snippet}

<Modal
	title={session ? 'End session' : 'Revoke API key'}
	size="compact"
	onclose={oncancel}
	{footer}
>
	{#if session && token.current}
		<p>This is the session you are using. You are signed out here and have to sign in again.</p>
	{:else if session}
		<p>
			Whoever uses the session that started on <strong>{formatDateTime(token.createdAt)}</strong> is signed
			out.
		</p>
	{:else}
		<p>
			Programs that use <strong>{token.name}</strong> stop working immediately. This cannot be undone.
		</p>
	{/if}
	{#if failure}<p class="failure" role="alert">{failure}</p>{/if}
</Modal>

<style>
	p {
		margin: 0.25rem 0 0.5rem;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.failure {
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.spacer {
		flex: 1;
	}
</style>
