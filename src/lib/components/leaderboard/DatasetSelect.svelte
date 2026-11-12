<!--
	@component
	Chooses the dataset of a leaderboard. A native select: accessible and the system picker on phones.
-->
<script lang="ts">
	import type { TaskDataset } from '#lib/data/index.ts';
	import { DATASET_VISIBILITY_LABELS } from '#lib/data/labels.ts';

	let {
		datasets,
		value,
		onselect
	}: {
		/** Without datasets, the select shows its loading state. */
		datasets?: readonly TaskDataset[];
		value?: string;
		onselect: (datasetId: string) => void;
	} = $props();

	const id = $props.id();
</script>

<div class="select">
	<label for={id}>Dataset</label>
	<select
		{id}
		{value}
		disabled={!datasets || datasets.length === 0}
		onchange={(event) => onselect(event.currentTarget.value)}
	>
		{#if !datasets}
			<option value="">Loading…</option>
		{:else}
			{#each datasets as dataset (dataset.id)}
				<option value={dataset.id}>
					{dataset.name}{dataset.visibility
						? ` (${DATASET_VISIBILITY_LABELS[dataset.visibility]})`
						: ''}
				</option>
			{:else}
				<option value="">No datasets</option>
			{/each}
		{/if}
	</select>
</div>

<style>
	.select {
		position: relative;
		flex: 0 1 22rem;
		min-width: 12rem;
	}

	label {
		position: absolute;
		top: 0.25rem;
		left: 0.75rem;
		color: var(--color-text-muted);
		font-size: 0.6875rem;
		line-height: 1;
		pointer-events: none;
	}

	select {
		width: 100%;
		height: 2.75rem;
		padding: 0.875rem 2rem 0 0.625rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.5rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		font: inherit;
		font-size: 0.8125rem;
		text-overflow: ellipsis;
		cursor: pointer;
	}

	select:focus-visible {
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
	}

	@media (width < 760px) {
		.select {
			flex-basis: 100%;
		}

		select {
			font-size: 1rem;
		}
	}
</style>
