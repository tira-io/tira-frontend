<script lang="ts">
	import type { DatasetDownload } from '#lib/data/index.ts';
	import { DATASET_PART_LABELS } from '#lib/data/labels.ts';

	let { downloads }: { downloads: readonly DatasetDownload[] } = $props();
</script>

<span class="links">
	{#each downloads as download, index (index)}
		<a
			href={download.url}
			rel="external noopener noreferrer"
			title={[download.fileName, download.md5 && `md5 ${download.md5}`]
				.filter(Boolean)
				.join(', ') || undefined}
		>
			{download.source} ({DATASET_PART_LABELS[download.part]})
		</a>
	{/each}
</span>

<style>
	.links {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}

	a {
		display: inline-block;
		padding: 0 0.625rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-primary);
		font-size: 0.75rem;
		font-weight: 500;
		line-height: 1.375rem;
		white-space: nowrap;
	}

	a:hover {
		border-color: var(--color-primary);
		background: var(--color-primary-container);
		text-decoration: none;
	}
</style>
