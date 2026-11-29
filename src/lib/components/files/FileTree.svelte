<!--
	@component
	The entries of a directory: files with size and md5, subdirectories as collapsible groups.
-->
<script lang="ts">
	import type { FileNode } from '#lib/data/index.ts';
	import Icon from '../icons/Icon.svelte';
	import { expandMore, file, folder } from '../icons/icons.ts';
	import CopyButton from './CopyButton.svelte';
	import FileTree from './FileTree.svelte';
	import { formatBytes } from './format.ts';

	let { entries, truncated = false }: { entries: readonly FileNode[]; truncated?: boolean } =
		$props();
</script>

<ul class="entries">
	{#each entries as entry, index (`${entry.kind}:${entry.name}:${index}`)}
		<li>
			{#if entry.kind === 'directory'}
				<details>
					<summary>
						<span class="chevron"><Icon path={expandMore} size={20} /></span>
						<Icon path={folder} size={20} />
						<span class="name">{entry.name}</span>
					</summary>
					<FileTree entries={entry.children} truncated={entry.truncated} />
				</details>
			{:else}
				<div class="file">
					<span class="icon"><Icon path={file} size={20} /></span>
					<div class="about">
						<div>
							<span class="name">{entry.name}</span>
							{#if entry.size !== undefined}<span class="size">{formatBytes(entry.size)}</span>{/if}
						</div>
						{#if entry.md5}
							<div class="md5"><span class="md5-label">md5</span> <code>{entry.md5}</code></div>
						{/if}
					</div>
					{#if entry.md5}<CopyButton value={entry.md5} label="md5 of {entry.name}" />{/if}
				</div>
			{/if}
		</li>
	{:else}
		{#if !truncated}<li class="note">No files</li>{/if}
	{/each}
	{#if truncated}<li class="note">More files, not listed</li>{/if}
</ul>

<style>
	.entries {
		margin: 0;
		padding: 0 0 0 1.25rem;
		list-style: none;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		padding-block: 0.375rem;
		color: var(--color-text-muted);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	.chevron {
		display: inline-flex;
		margin-left: -1.25rem;
		transform: rotate(-90deg);
		transition: transform 0.15s;
	}

	details[open] > summary .chevron {
		transform: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.chevron {
			transition: none;
		}
	}

	.file {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding-block: 0.5rem;
	}

	.icon {
		display: inline-flex;
		color: var(--color-text-muted);
	}

	.about {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.name {
		color: var(--color-text);
		font-weight: 600;
	}

	.size {
		margin-left: 0.5rem;
		color: var(--color-text-muted);
	}

	.md5 {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.md5-label {
		font-weight: 600;
	}

	code {
		font-family: inherit;
	}

	.note {
		padding-block: 0.375rem;
		color: var(--color-text-muted);
	}
</style>
