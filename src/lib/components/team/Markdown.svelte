<!--
	@component
	Renders the Markdown subset of `parseMarkdown` as elements; nothing of the input becomes HTML.
-->
<script lang="ts">
	import { parseMarkdown, type Inline } from '#lib/markdown.ts';

	let { text }: { text: string } = $props();
	const blocks = $derived(parseMarkdown(text));
</script>

{#snippet inline(parts: readonly Inline[])}
	{#each parts as part, index (index)}
		{#if part.kind === 'strong'}<strong>{part.text}</strong>
		{:else if part.kind === 'em'}<em>{part.text}</em>
		{:else if part.kind === 'code'}<code>{part.text}</code>
		{:else if part.kind === 'link'}<a
				href={part.href}
				target="_blank"
				rel="external noopener noreferrer"
			>
				{part.text}
			</a>
		{:else}{part.text}{/if}
	{/each}
{/snippet}

<div class="markdown">
	{#each blocks as block, index (index)}
		{#if block.kind === 'heading'}
			<p><strong>{@render inline(block.inline)}</strong></p>
		{:else if block.kind === 'paragraph'}
			<p>{@render inline(block.inline)}</p>
		{:else if block.kind === 'list' && block.ordered}
			<ol>
				{#each block.items as item, itemIndex (itemIndex)}<li>{@render inline(item)}</li>{/each}
			</ol>
		{:else if block.kind === 'list'}
			<ul>
				{#each block.items as item, itemIndex (itemIndex)}<li>{@render inline(item)}</li>{/each}
			</ul>
		{/if}
	{/each}
</div>

<style>
	.markdown {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		overflow-wrap: anywhere;
	}

	p,
	ul,
	ol {
		margin: 0;
	}

	ul,
	ol {
		padding-left: 1.5rem;
	}

	code {
		padding: 0 0.25rem;
		border-radius: 0.25rem;
		background: rgb(0 0 0 / 0.06);
		font-family: monospace;
		font-size: 0.875em;
	}
</style>
