<script lang="ts">
	import { onDestroy } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { check, contentCopy } from '../icons/icons.ts';
	import { CopyFeedback } from './copy.svelte.ts';

	let {
		value,
		label
	}: {
		value: string;
		/** What is copied, for assistive technology, e.g. "md5 of inputs.jsonl". */
		label: string;
	} = $props();

	const feedback = new CopyFeedback();
	onDestroy(() => feedback.dispose());
</script>

<button
	type="button"
	class="copy"
	aria-label="Copy {label}"
	title="Copy {label}"
	onclick={() => feedback.copy(value)}
>
	<Icon path={feedback.copied ? check : contentCopy} size={20} />
</button>
<span class="sr-only" aria-live="polite">{feedback.copied ? `Copied ${label}` : ''}</span>

<style>
	.copy {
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

	.copy:hover {
		background: var(--color-primary-tint);
		color: var(--color-text);
	}
</style>
