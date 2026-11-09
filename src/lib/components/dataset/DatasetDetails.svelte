<!--
	@component
	The details of a dataset: description, links and the file listing. Shown when a row of the
	dataset table is expanded.
-->
<script lang="ts">
	import type { Dataset } from '#lib/data/index.ts';
	import { FILE_ROOT_LABELS, irDatasetsUrl } from '#lib/data/labels.ts';
	import FileTree from '../files/FileTree.svelte';
	import Icon from '../icons/Icon.svelte';
	import { expandMore } from '../icons/icons';
	import DownloadLinks from './DownloadLinks.svelte';
	import RichText from './RichText.svelte';

	let { dataset }: { dataset: Dataset } = $props();
	const headingId = $props.id();
</script>

<div class="details" class:with-files={dataset.files}>
	<div class="about">
		{#if dataset.description}
			<div class="description"><RichText text={dataset.description} /></div>
		{:else}
			<p class="description muted">No description.</p>
		{/if}

		<dl class="facts">
			<div>
				<dt>IR Datasets ID</dt>
				<dd>
					{#each dataset.irDatasetsIds as id, index (index)}
						<a href={irDatasetsUrl(id)} rel="external noopener noreferrer"><code>{id}</code></a>
					{:else}
						<span class="muted">Not linked</span>
					{/each}
				</dd>
			</div>
			<div>
				<dt>Search</dt>
				<dd>
					{#if dataset.chatnoirIndex}
						ChatNoir <code>{dataset.chatnoirIndex}</code>
					{:else}
						<span class="muted">Not available</span>
					{/if}
				</dd>
			</div>
			<div>
				<dt>Download</dt>
				<dd>
					{#if dataset.downloads.length > 0}
						<DownloadLinks downloads={dataset.downloads} />
					{:else}
						<span class="muted">Not available</span>
					{/if}
				</dd>
			</div>
		</dl>
	</div>

	{#if dataset.files}
		<section class="files" aria-labelledby={headingId}>
			<h3 id={headingId}>Files</h3>
			{#each dataset.files as root, index (index)}
				<details open>
					<summary>
						<span class="chevron"><Icon path={expandMore} size={20} /></span>
						<code class="root">{root.name}</code>
						{#if FILE_ROOT_LABELS[root.name]}
							<span class="root-label">{FILE_ROOT_LABELS[root.name]}</span>
						{/if}
					</summary>
					<FileTree entries={root.children} truncated={root.truncated} />
				</details>
			{/each}
		</section>
	{/if}
</div>

<style>
	.details {
		display: grid;
		gap: 1.5rem;
		font-size: 0.875rem;
		line-height: 1.5rem;
		white-space: normal;
	}

	.details.with-files {
		grid-template-columns: minmax(0, 1fr) minmax(18rem, 33rem);
	}

	.description {
		margin: 0 0 1rem;
		max-width: 48rem;
		color: var(--color-text);
	}

	.muted {
		color: var(--color-text-muted);
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 2rem;
		margin: 0;
	}

	dt {
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
	}

	dd {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.5rem;
		margin: 0;
	}

	code {
		font-family: inherit;
		overflow-wrap: anywhere;
	}

	.files {
		padding: 1rem 1.25rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	h3 {
		margin: 0 0 0.5rem;
		font-size: 0.9375rem;
	}

	.files > details + details {
		border-top: 1px solid var(--color-surface-mid);
	}

	summary {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-block: 0.5rem;
		color: var(--color-text-muted);
		cursor: pointer;
		list-style: none;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	.chevron {
		display: inline-flex;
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

	.root {
		padding: 0 0.5rem;
		border-radius: 0.375rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-weight: 600;
	}

	@media (width < 1000px) {
		.details.with-files {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
