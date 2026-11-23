<!--
	@component
	The participant's token, hidden until revealed, with buttons to reveal and copy it.
-->
<script lang="ts">
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import Icon from '../icons/Icon.svelte';
	import { visibility, visibilityOff } from '../icons/icons.ts';

	let { token, revealed = $bindable(false) }: { token: string; revealed?: boolean } = $props();

	const MASK = '••••••••••••••••';
</script>

<div class="token">
	<div class="value">
		<small>Your TIRA token (sample)</small>
		<code>{revealed ? token : MASK}</code>
	</div>
	<button
		type="button"
		class="reveal"
		aria-label={revealed ? 'Hide token' : 'Show token'}
		aria-pressed={revealed}
		onclick={() => (revealed = !revealed)}
	>
		<Icon path={revealed ? visibilityOff : visibility} size={20} />
	</button>
	<LabelledCopyButton value={token} label="token" />
</div>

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

	.reveal:hover {
		background: rgb(31 79 163 / 0.1);
	}
</style>
