<!--
	@component
	A placeholder bar for text that is still loading. Put it where the text will be: it takes the
	font size and line height of its parent, so the layout does not move when the text arrives.

	It is hidden from assistive technology. Announce the loading state once per region instead,
	e.g. with a visually hidden `role="status"` text and `aria-busy` on the container.
-->
<script lang="ts">
	let {
		width = '100%',
		height = '0.75em',
		block = false
	}: {
		/** CSS width, ideally close to the expected text, e.g. `12ch` or `60%`. */
		width?: string;
		/** CSS height. The default matches the x-height of the surrounding text. */
		height?: string;
		/** Takes a line of its own, e.g. for one line of a paragraph. */
		block?: boolean;
	} = $props();
</script>

<span class={['skeleton', { block }]} aria-hidden="true" style:width style:height></span>

<style>
	.skeleton {
		display: inline-block;
		max-width: 100%;
		vertical-align: middle;
		border-radius: 0.25rem;
		background: linear-gradient(90deg, transparent 30%, rgb(255 255 255 / 0.6) 50%, transparent 70%)
			var(--color-surface-mid);
		background-size: 300% 100%;
		/* Appear only if loading takes a moment, so fast responses do not flicker. */
		animation:
			appear 0.2s ease-out 0.15s both,
			shimmer 1.6s ease-in-out 0.35s infinite;
	}

	/*
	 * Takes exactly one line of the surrounding text, so stacked bars are as tall as the paragraph:
	 * half the leading above and below each bar. Only top margins between bars, because adjacent
	 * top and bottom margins would collapse into one.
	 */
	.block {
		--half-leading: calc((1lh - 0.75em) / 2);
		display: block;
		margin-block: calc(2 * var(--half-leading)) 0;
	}

	.block:first-child {
		margin-top: var(--half-leading);
	}

	.block:last-child {
		margin-bottom: var(--half-leading);
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	@keyframes shimmer {
		from {
			background-position: 100% 0;
		}
		to {
			background-position: 0 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.skeleton {
			animation: appear 0s 0.15s both;
		}
	}
</style>
