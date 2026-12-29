<!--
	@component
	Where a publication can be read or looked up, as a row of short links.
-->
<script lang="ts">
	import type { Publication } from '#lib/data/index.ts';
	import { PUBLICATION_PLATFORM_LABELS } from '#lib/data/labels.ts';

	let { publication }: { publication: Publication } = $props();
</script>

<span class="links">
	{#each publication.links as { platform, url } (platform)}
		{@const label = PUBLICATION_PLATFORM_LABELS[platform]}
		<a
			href={url}
			target="_blank"
			rel="external noopener noreferrer"
			aria-label="{label}: {publication.title}"
		>
			{label}
		</a>
	{/each}
</span>

<style>
	.links {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0 0.625rem;
	}

	a {
		font-size: 0.75rem;
		font-weight: 600;
		white-space: nowrap;
	}

	/* With enough room, a long title wraps rather than the links of every row. */
	@media (width >= 1000px) {
		.links {
			flex-wrap: nowrap;
		}
	}
</style>
