<!--
	@component
	What happens with a code submission after it was submitted, for its team: the next steps, the state
	of the automatic review, and how the executions on the task's datasets went. Organizers and admins
	run and review submissions themselves and do not need it.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { TeamRuns, TeamSoftwareEntry } from '#lib/data/model.ts';
	import { Resource } from '../admin/resource.svelte.ts';
	import { organizerGroupUrl } from '#lib/links.ts';
	import { checkCircle, error, schedule } from '../icons/icons.ts';
	import Icon from '../icons/Icon.svelte';
	import Markdown from './Markdown.svelte';
	import { submissionVerdict, summarizeExecutions } from './submission-status.ts';

	let {
		name,
		taskName,
		released,
		human,
		organizer,
		onedit,
		runs
	}: {
		name: string;
		taskName: string;
		/** The automatic review found no concerns (or an organizer approved the submission). */
		released: boolean;
		/** The organizer hosting the task, if known. */
		organizer?: { id: string; name: string };
		/** What an organizer decided about the code and its execution. */
		human?: NonNullable<TeamSoftwareEntry['humanReview']>;
		/** Opens the dialog to edit the meta data of the submission. */
		onedit: () => void;
		/** Loads the runs of the submission. */
		runs: () => Promise<TeamRuns>;
	} = $props();

	const loaded = new Resource<TeamRuns>(() => runs());
	onMount(() => {
		// The data arrives after the page, so the browser cannot scroll to `#status` itself.
		void loaded.load().then(() => {
			if (location.hash === '#status') document.getElementById('status')?.scrollIntoView();
		});
	});

	const summary = $derived(summarizeExecutions(loaded.value?.entries ?? []));
	const execution = $derived(
		{
			none: { tone: 'wait', icon: schedule, label: 'Waiting for execution' },
			pending: { tone: 'wait', icon: schedule, label: 'Under review' },
			problems: { tone: 'bad', icon: error, label: 'Problems found' },
			succeeded: { tone: 'good', icon: checkCircle, label: 'Succeeded' }
		}[summary.status]
	);
	const verdict = $derived(
		{
			valid: { tone: 'good', icon: checkCircle, label: 'Valid Submission' },
			problems: { tone: 'bad', icon: error, label: 'Potential Problems' },
			'in-progress': { tone: 'wait', icon: schedule, label: 'In Progress' }
		}[submissionVerdict(released, summary, human)]
	);
	// An organizer's decision or message replaces what organizers will do.
	const reviewed = $derived(
		!!human && (!!human.comment || human.code !== 'pending' || human.execution !== 'pending')
	);
	const times = (count: number) => (count === 1 ? 'once' : `${count} times`);
</script>

<section id="status" class="status" aria-labelledby="status-heading">
	<header>
		<h3 id="status-heading">Status of Submission {name}</h3>
		{#if loaded.value}
			<span class={['badge', verdict.tone]} data-testid="verdict-badge">
				<Icon path={verdict.icon} size={18} />
				{verdict.label}
			</span>
		{/if}
	</header>
	<div class="text">
		<p>
			Thank you very much for your submission <strong>{name}</strong> to the task
			<strong>{taskName}</strong>. Please
			<button type="button" class="link" onclick={onedit}>edit the meta data</button> of the submission
			so that it has a good name and a meaningful description.
		</p>
		{#if reviewed}
			{#if human?.comment}
				<blockquote>
					<span class="kind">
						Message from the organizers
						{#if organizer}
							<a
								href={organizerGroupUrl(organizer.id)}
								target="_blank"
								rel="external noopener noreferrer"
							>
								{organizer.name}
							</a>
						{/if}
					</span>
					<Markdown text={human.comment} />
				</blockquote>
			{/if}
		{:else}
			<p>
				The organizers
				{#if organizer}
					<a
						href={organizerGroupUrl(organizer.id)}
						target="_blank"
						rel="external noopener noreferrer"
					>
						{organizer.name}
					</a>
				{/if}
				will:
			</p>
			<ul>
				<li>review the submission (with the help of LLM agents)</li>
				<li>run it on datasets to verify that the software works</li>
			</ul>
			<p>Please allow that this might take between 1 to 3 days.</p>
			<p>In case there are questions or problems, the organizers will reach out to you.</p>
		{/if}
	</div>

	<div class="badges">
		<div class="card">
			<span class="kind">LLM review</span>
			<span class={['badge', released ? 'good' : 'wait']} data-testid="review-badge">
				<Icon path={released ? checkCircle : schedule} size={18} />
				{released ? 'Succeeded' : 'Under review'}
			</span>
			{#if !released}
				<p>The automatic review is in progress (please allow 1 to 3 days).</p>
			{/if}
		</div>

		<div class="card">
			<span class="kind">Execution</span>
			{#if loaded.status.kind === 'failed'}
				<p role="alert">{loaded.status.message}</p>
			{:else if !loaded.value}
				<span class="badge wait">Loading…</span>
			{:else}
				<span class={['badge', execution.tone]} data-testid="execution-badge">
					<Icon path={execution.icon} size={18} />
					{execution.label}
				</span>
				{#if summary.total === 0}
					<p>The software was not executed yet.</p>
				{:else}
					<p>The software was executed <strong>{times(summary.total)}</strong>.</p>
					<ul class="counts">
						<li class="good"><strong>{summary.valid}</strong> reviewed as valid</li>
						<li class="bad"><strong>{summary.invalid}</strong> reviewed as invalid</li>
						<li class="wait"><strong>{summary.pending}</strong> pending review</li>
					</ul>
				{/if}
			{/if}
		</div>
	</div>
</section>

<style>
	.status {
		scroll-margin-top: 5rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 1.25rem 1.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
	}

	h3 {
		margin: 0;
		font-size: 1.125rem;
		overflow-wrap: anywhere;
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.text p,
	.card p {
		margin: 0;
		line-height: 1.5rem;
	}

	blockquote {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0.25rem 0 0;
		padding: 0.5rem 0 0.5rem 0.875rem;
		border-left: 0.25rem solid var(--color-primary);
		overflow-wrap: anywhere;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-primary);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}

	.badges {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: 0.75rem;
	}

	.card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	.kind a {
		text-transform: none;
		letter-spacing: 0;
	}

	.kind {
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--color-text-muted);
	}

	.badge {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.25rem 0.75rem 0.25rem 0.5rem;
		border-radius: 1rem;
		font-weight: 600;
	}

	.badge.good {
		background: var(--color-success-container);
		color: var(--color-success);
	}

	.badge.wait {
		background: #fff1c2;
		color: #6b4e00;
	}

	.badge.bad {
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.counts {
		display: grid;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.counts li {
		padding-left: 0.625rem;
		border-left: 0.25rem solid currentColor;
		color: var(--color-text);
	}

	.counts .good {
		border-color: var(--color-success);
	}

	.counts .wait {
		border-color: #d9a400;
	}

	.counts .bad {
		border-color: var(--color-error);
	}
</style>
