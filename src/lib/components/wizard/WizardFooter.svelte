<!--
	@component
	The `footer` of a wizard `Modal`: Back on the left, Next (or the final action) on the right and,
	between them, why the user cannot continue yet. The reason is announced politely when it changes.
-->
<script lang="ts">
	import Button from '../button/Button.svelte';
	import { arrowBack, arrowForward, check } from '../icons/icons.ts';

	let {
		backLabel = 'Back',
		onback,
		nextLabel,
		onnext,
		last = false,
		blocker,
		busy = false
	}: {
		backLabel?: string;
		onback: () => void;
		nextLabel: string;
		onnext: () => void;
		/** The next button finishes the wizard, so it shows a check mark instead of an arrow. */
		last?: boolean;
		/** Why the user cannot continue yet; disables the next button. */
		blocker?: string;
		/** The final action is running; both buttons wait for it. */
		busy?: boolean;
	} = $props();
</script>

<Button label={backLabel} icon={arrowBack} variant="text" disabled={busy} onclick={onback} />
<p class="hint" aria-live="polite">{blocker ?? ''}</p>
<Button
	label={nextLabel}
	trailingIcon={last ? check : arrowForward}
	disabled={!!blocker || busy}
	onclick={onnext}
/>

<style>
	.hint {
		flex: 1;
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}
</style>
