<!--
	@component
	All scores and facts of a run, shown when its row is expanded, with what the viewer can do with
	it: see how to reproduce it, and, for reviewers, review it.
-->
<script lang="ts">
	import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
	import { formatScore } from '#lib/leaderboard/leaderboard.ts';
	import Button from '../button/Button.svelte';
	import { rateReview, terminal } from '../icons/icons.ts';

	let {
		entry,
		measures,
		onreproduce,
		onreview
	}: {
		entry: LeaderboardEntry;
		measures: readonly Measure[];
		/** Opens how to reproduce and cite the run. Without it, the action is left out. */
		onreproduce?: () => void;
		/** Opens the review of the run; only for reviewers of the task. */
		onreview?: () => void;
	} = $props();

	const REVIEW_LABELS: Record<LeaderboardEntry['review'], string> = {
		valid: 'Valid',
		invalid: 'Invalid',
		unreviewed: 'Not reviewed yet'
	};

	const visibilityText = $derived(
		[entry.published ? 'Published' : 'Not published', entry.blinded && 'output hidden']
			.filter(Boolean)
			.join(', ')
	);
</script>

<div class="details">
	<dl class="facts">
		<div>
			<dt>Team</dt>
			<dd>{entry.team.name}</dd>
		</div>
		<div>
			<dt>Run</dt>
			<dd><code>{entry.runId}</code></dd>
		</div>
		{#if entry.approach}
			<div>
				<dt>Approach</dt>
				<dd>{entry.approach}</dd>
			</div>
		{/if}
		<div>
			<dt>Submitted as</dt>
			<dd>{entry.submission === 'upload' ? 'Uploaded run file' : 'Software run on TIRA'}</dd>
		</div>
		<div>
			<dt>Review</dt>
			<dd>{REVIEW_LABELS[entry.review]}</dd>
		</div>
		<div>
			<dt>Visibility</dt>
			<dd>{visibilityText}</dd>
		</div>
	</dl>

	{#if measures.length > 0}
		<table class="scores">
			<caption class="sr-only">Scores of {entry.team.name}</caption>
			<thead>
				<tr>
					{#each measures as measure (measure.key)}<th scope="col">{measure.label}</th>{/each}
				</tr>
			</thead>
			<tbody>
				<tr>
					{#each measures as measure (measure.key)}
						<td>{formatScore(entry.scores[measure.key])}</td>
					{/each}
				</tr>
			</tbody>
		</table>
	{/if}

	{#if entry.links.download || entry.links.serp || entry.links.code || entry.team.url}
		<p class="links">
			{#if entry.links.download}<a href={entry.links.download} rel="external">Download run</a>{/if}
			{#if entry.links.serp}<a href={entry.links.serp} rel="external">Search results</a>{/if}
			{#if entry.links.code}<a href={entry.links.code} rel="external noopener">Code</a>{/if}
			{#if entry.team.url}<a href={entry.team.url} rel="external noopener">Team page</a>{/if}
		</p>
	{/if}
	{#if onreproduce || onreview}
		<div class="actions">
			{#if onreproduce}
				<Button label="How to reproduce" icon={terminal} variant="outlined" onclick={onreproduce} />
			{/if}
			{#if onreview}
				<Button label="Review run" icon={rateReview} variant="outlined" onclick={onreview} />
			{/if}
		</div>
	{/if}
</div>

<style>
	.details {
		display: grid;
		gap: 0.75rem;
		font-size: 0.8125rem;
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
		margin: 0;
	}

	code {
		font-family: inherit;
	}

	.scores {
		border-collapse: collapse;
	}

	.scores th,
	.scores td {
		padding: 0.125rem 1rem 0.125rem 0;
		text-align: start;
		font-variant-numeric: tabular-nums;
	}

	.scores th {
		color: var(--color-text-muted);
		font-weight: 600;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		margin: 0;
		font-weight: 600;
	}
</style>
