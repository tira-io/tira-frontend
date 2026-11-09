<!--
	@component
	Renders `RichText` from the data layer. It contains no HTML, so nothing from a backend is ever
	interpreted as markup; links open in a new tab.
-->
<script lang="ts">
	import type { RichText } from '#lib/data/index.ts';

	let { text }: { text: RichText } = $props();
</script>

{#each text as paragraph, index (index)}
	<p>
		{#each paragraph as span, spanIndex (spanIndex)}
			{#if span.href}
				<a href={span.href} rel="external noopener noreferrer" target="_blank">{span.text}</a>
			{:else}
				{span.text}
			{/if}
		{/each}
	</p>
{/each}

<style>
	p {
		margin: 0 0 0.75rem;
	}

	p:last-child {
		margin-bottom: 0;
	}
</style>
