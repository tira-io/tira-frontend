<!--
	@component
	A button with a visible "Copy" label that turns into "Copied" for a moment. `dark` is for use
	on a dark background such as a terminal.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { check, contentCopy } from '../icons/icons.ts';
	import { CopyFeedback } from './copy.svelte.ts';

	let {
		value,
		label,
		dark = false
	}: {
		/** The text, or a function that loads it when the button is clicked. */
		value: string | (() => Promise<string | undefined>);
		/** What is copied, for assistive technology, e.g. "token". */
		label: string;
		dark?: boolean;
	} = $props();

	const feedback = new CopyFeedback();
	onDestroy(() => feedback.dispose());
</script>

<button
	type="button"
	class="copy"
	class:dark
	class:copied={feedback.copied}
	aria-label="Copy {label}"
	onclick={() => feedback.copy(value)}
>
	<Icon path={feedback.copied ? check : contentCopy} size={16} />
	{feedback.copied ? 'Copied' : 'Copy'}
</button>
<span class="sr-only" aria-live="polite">{feedback.copied ? `Copied ${label}` : ''}</span>

<style>
	.copy {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.375rem;
		height: 2rem;
		padding: 0 0.75rem 0 0.625rem;
		border: 1px solid var(--color-outline);
		border-radius: 1rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
	}

	.copy:hover {
		background: var(--color-surface-mid);
	}

	.dark {
		border-color: #4a5062;
		background: #2a2d36;
		color: #e8eaf1;
	}

	.dark:hover {
		background: #363a46;
	}

	.copied,
	.copied:hover {
		border-color: var(--color-success-container);
		background: var(--color-success-container);
		color: var(--color-success);
	}
</style>
