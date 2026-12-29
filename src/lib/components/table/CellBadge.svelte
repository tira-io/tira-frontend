<script lang="ts">
	import Abbreviated from '../abbreviated/Abbreviated.svelte';

	let {
		text,
		tone = 'neutral'
	}: {
		text: string;
		/** `strong` is filled and `accent` outlined in the primary colour, to tell values apart. */
		tone?: 'neutral' | 'accent' | 'strong';
	} = $props();
</script>

<!-- Never wider than the cell; longer text is shortened in the middle, the full text is the tooltip. -->
<span class={['badge', { accent: tone === 'accent', strong: tone === 'strong' }]}>
	<Abbreviated {text} />
</span>

<style>
	.badge {
		display: inline-flex;
		box-sizing: border-box;
		max-width: 100%;
		padding: 0 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.375rem;
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.125rem;
		vertical-align: top;
	}

	.accent,
	.strong {
		border-color: var(--color-primary);
		font-weight: 600;
	}

	.accent {
		background: transparent;
		color: var(--color-primary);
	}

	.strong {
		background: var(--color-primary);
		color: var(--color-on-dark);
	}
</style>
