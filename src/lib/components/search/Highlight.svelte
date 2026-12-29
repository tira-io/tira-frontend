<!--
	@component
	Text with the searched words marked, to show why a result was found.
-->
<script lang="ts">
	import { findWords } from '#lib/text.ts';

	let {
		text,
		words
	}: {
		text: string;
		/** From `wordsOf`. */
		words: readonly string[];
	} = $props();

	const parts = $derived.by(() => {
		const list: { text: string; marked: boolean }[] = [];
		let end = 0;
		for (const range of findWords(text, words)) {
			if (range.start > end) list.push({ text: text.slice(end, range.start), marked: false });
			list.push({ text: text.slice(range.start, range.end), marked: true });
			end = range.end;
		}
		if (end < text.length) list.push({ text: text.slice(end), marked: false });
		return list;
	});
</script>

<!-- On one line: whitespace between the parts would show. -->
{#each parts as part, index (index)}{#if part.marked}<mark>
			{part.text}
		</mark>{:else}{part.text}{/if}{/each}

<style>
	mark {
		background: none;
		color: inherit;
		font-weight: 700;
		text-decoration: underline;
		text-decoration-color: var(--color-primary);
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
</style>
