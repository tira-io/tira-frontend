<!--
	@component
	Text that is shortened in the middle ("generative-ai-…-panclef-2026") when it does not fit, never
	at the end (see `abbreviate.ts`). The browser decides where to cut, so the text uses exactly the
	room it has; the full text is the tooltip. Use it for every text that may be cut off.

	The beginning can be grey (`muted`), e.g. the part of a name the row above repeats. Inside a link
	only the colour changes; the whole text stays the link.
-->
<script lang="ts">
	import { splitForAbbreviation } from '#lib/abbreviate.ts';

	let {
		text,
		muted,
		maxTail
	}: {
		text: string;
		/** The beginning of `text` to show in grey. Ignored if `text` does not start with it. */
		muted?: string;
		/** At most this many characters at the end always stay visible. */
		maxTail?: number;
	} = $props();

	const parts = $derived(splitForAbbreviation(text, maxTail));
	const mutedLength = $derived(muted && text.startsWith(muted) ? muted.length : 0);
	// The grey beginning can reach into the tail. Spaces have no colour, so a grey part of only
	// spaces (e.g. the one before the year in `Touché 2021`) is left as it is.
	const headMuted = $derived(Math.min(mutedLength, parts.head.length));
	const tailMuted = $derived.by(() => {
		const length = Math.max(0, mutedLength - parts.head.length);
		return parts.tail.slice(0, length).trim() ? length : 0;
	});
</script>

<span class="abbreviated" title={text}>
	<span class="head">
		{#if headMuted}<span class="muted">
				{parts.head.slice(0, headMuted)}
			</span>{/if}{parts.head.slice(headMuted)}
	</span>{#if parts.tail}<span class="tail">
			{#if tailMuted}<span class="muted">
					{parts.tail.slice(0, tailMuted)}
				</span>{/if}{parts.tail.slice(tailMuted)}
		</span>{/if}
</span>

<style>
	.abbreviated {
		display: inline-flex;
		min-width: 0;
		max-width: 100%;
		vertical-align: bottom;
	}

	/*
	 * The head gives way first, the tail always stays. It is one line of normal text that may break
	 * between any two characters (not only at spaces, which would leave a gap before the tail) and is clipped after the first line ("…"). So its minimum width is tiny and its
	 * preferred width the whole text: in a table the column grows with the text while there is room
	 * and shrinks (instead of scrolling) when there is none. `text-overflow` could not do this, as
	 * unbreakable text always asks for its full width.
	 */
	.head {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 1;
		line-clamp: 1;
		min-width: 0;
		overflow: hidden;
		word-break: break-all;
		white-space: normal;
	}

	.tail {
		flex: none;
		/* Keeps the space the tail may start with. */
		white-space: pre;
	}

	.muted {
		color: var(--color-text-muted);
	}
</style>
