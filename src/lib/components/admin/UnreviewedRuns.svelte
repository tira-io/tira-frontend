<!--
	The runs of one dataset that wait for a review, each with a button that opens it for review.
	Loads the list when it is first shown.
-->
<script lang="ts">
	import type { LeaderboardEntry } from '#lib/data/model.ts';
	import Button from '../button/Button.svelte';
	import { rateReview, refresh } from '../icons/icons.ts';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import type { Resource } from './resource.svelte.ts';

	let {
		runs,
		datasetName,
		onreview
	}: {
		runs: Resource<readonly LeaderboardEntry[]>;
		datasetName: string;
		onreview: (run: LeaderboardEntry) => void;
	} = $props();

	$effect(() => {
		void runs.ensure();
	});

	const value = $derived(runs.value);
</script>

{#if runs.status.kind === 'failed'}
	<div class="failure" role="alert">
		<p>{runs.status.message}</p>
		<Button label="Try again" icon={refresh} variant="outlined" onclick={() => void runs.load()} />
	</div>
{:else if !value}
	<div aria-busy="true">
		<span class="sr-only" role="status">Loading the runs to review…</span>
		<Skeleton width="70%" block />
	</div>
{:else if value.length === 0}
	<p class="empty">
		No run of this dataset waits for a review that you can see here. Its leaderboard lists every
		run.
	</p>
{:else}
	<ul class="runs" aria-label="Runs to review on {datasetName}">
		{#each value as run (run.id)}
			<li>
				<span class="who">
					<strong>{run.team.name}</strong>
					{#if run.approach}<span class="approach">{run.approach}</span>{/if}
				</span>
				<span class="facts">
					<code>{run.runId}</code>
					<span>{run.submission === 'upload' ? 'Uploaded run' : 'Software run'}</span>
					{#if run.published}<span>Published</span>{/if}
					{#if run.blinded}<span>Blinded</span>{/if}
				</span>
				<Button label="Review" icon={rateReview} variant="outlined" onclick={() => onreview(run)} />
			</li>
		{/each}
	</ul>
{/if}

<style>
	.runs {
		display: grid;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--color-outline-variant);
	}

	li:last-child {
		border-bottom: none;
	}

	.who {
		display: flex;
		flex-direction: column;
		min-width: 10rem;
	}

	.approach,
	.facts,
	.empty {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.facts {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
	}

	.empty {
		margin: 0;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border-radius: 1rem;
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.failure p {
		flex: 1;
		margin: 0;
	}
</style>
