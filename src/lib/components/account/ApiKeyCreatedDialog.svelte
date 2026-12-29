<!--
	@component
	Shows the secret of a new API key. It is the only time: the backend does not tell it again, so the
	dialog says to copy it now. It is only shown here, never in the page, the address or the title.
-->
<script lang="ts">
	import Button from '#lib/components/button/Button.svelte';
	import CopyButton from '#lib/components/files/CopyButton.svelte';
	import Modal from '#lib/components/modal/Modal.svelte';

	let {
		name,
		secret,
		onclose
	}: {
		name: string;
		secret: string;
		onclose: () => void;
	} = $props();

	const command = $derived(`tira-cli login --token ${secret}`);
</script>

{#snippet footer()}
	<span class="spacer"></span>
	<Button label="Done" onclick={onclose} />
{/snippet}

<Modal title="API key created" size="compact" {onclose} {footer}>
	<p class="usage first">Log in the TIRA client with this command:</p>
	<div class="secret">
		<code data-testid="api-key-command">{command}</code>
		<CopyButton value={command} label="the login command" />
	</div>
	<p class="warning" role="alert">
		Copy the key for <strong>{name}</strong> now. For your security, it cannot be shown again.
	</p>
	<div class="secret">
		<code data-testid="api-key-secret">{secret}</code>
		<CopyButton value={secret} label="the API key" />
	</div>
	<p class="usage">
		Other programs send the key as <code>Authorization: Bearer &lt;key&gt;</code>.
	</p>
</Modal>

<style>
	.warning {
		margin: 0.75rem 0;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.secret {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
	}

	.secret code {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		user-select: all;
	}

	.usage.first {
		margin: 0.25rem 0 0.5rem;
	}

	.usage {
		margin: 0.75rem 0 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	code {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
	}

	.spacer {
		flex: 1;
	}
</style>
