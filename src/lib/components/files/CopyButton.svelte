<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { check, contentCopy } from '../icons/icons';

	let {
		value,
		label
	}: {
		value: string;
		/** What is copied, for assistive technology, e.g. "md5 of inputs.jsonl". */
		label: string;
	} = $props();

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
		} catch {
			return; // No permission or no clipboard: nothing to confirm.
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 2000);
	}
</script>

<button type="button" class="copy" aria-label="Copy {label}" title="Copy {label}" onclick={copy}>
	<Icon path={copied ? check : contentCopy} size={20} />
</button>
<span class="sr-only" aria-live="polite">{copied ? `Copied ${label}` : ''}</span>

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
		background: rgb(31 79 163 / 0.1);
		color: var(--color-text);
	}
</style>
