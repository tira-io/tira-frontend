<!--
	@component
	A dialog of the Submissions pages that changes something: its fields, Cancel and one action. While
	the action runs, both buttons are disabled; if it fails, the reason is shown above the buttons and
	the dialog stays open with what was entered. `onsubmit` checks the fields first and simply returns
	if they need fixing; the owner closes the dialog when the action succeeded.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { describeFailure } from '../admin/failure.ts';
	import Button from '../button/Button.svelte';
	import Modal from '../modal/Modal.svelte';

	let {
		title,
		submitLabel,
		submitIcon,
		danger = false,
		compact = true,
		onclose,
		onsubmit,
		children
	}: {
		title: string;
		submitLabel: string;
		submitIcon?: string;
		/** The action removes something: the button is red. */
		danger?: boolean;
		/** As tall as the content and narrow; `false` for long forms that need the room. */
		compact?: boolean;
		onclose: () => void;
		/** Runs the action; a rejection is shown in the dialog. */
		onsubmit: () => Promise<void>;
		children: Snippet;
	} = $props();

	let busy = $state(false);
	let failure: string | undefined = $state();

	async function submit(event?: SubmitEvent) {
		event?.preventDefault();
		if (busy) return;
		busy = true;
		failure = undefined;
		try {
			await onsubmit();
		} catch (reason) {
			failure = describeFailure(reason);
		} finally {
			busy = false;
		}
	}

	const formId = $props.id();
</script>

{#snippet footer()}
	<Button label="Cancel" variant="text" disabled={busy} onclick={onclose} />
	<span class="spacer"></span>
	<Button
		label={submitLabel}
		icon={submitIcon}
		variant={danger ? 'danger' : 'filled'}
		disabled={busy}
		onclick={() => void submit()}
	/>
{/snippet}

<Modal {title} {onclose} {footer} size={compact ? 'compact' : 'default'}>
	<!-- Enter in a text field submits, like in any form. -->
	<form id={formId} class="fields" onsubmit={submit} novalidate>
		{@render children()}
		<button type="submit" hidden aria-hidden="true" tabindex="-1"></button>
	</form>
	{#if failure}<p class="failure" role="alert">{failure}</p>{/if}
</Modal>

<style>
	.fields {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding-top: 0.25rem;
	}

	.failure {
		margin: 1rem 0 0;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
		overflow-wrap: anywhere;
	}

	.spacer {
		flex: 1;
	}
</style>
