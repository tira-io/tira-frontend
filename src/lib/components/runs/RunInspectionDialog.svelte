<!--
	@component
	A run as its team or a reviewer inspects it: its review, what it wrote (files, standard output
	and error, TIRA's log) and how it ran. Reviewers also review the run here; whoever may publish
	or blind it finds the toggles. Output the viewer may not see is said to be hidden, not empty.

	Every change is sent on a click only and never repeated on its own; `onchange` tells the owner
	what changed, so a list can show it without loading again.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { RunService } from '#lib/data/run-service.ts';
	import type { ReviewInput, RunInspection, RunRef, RunReview } from '#lib/data/model.ts';
	import { describeFailure, isSignedOut } from '../admin/failure.ts';
	import { Resource } from '../admin/resource.svelte.ts';
	import Button from '../button/Button.svelte';
	import CheckboxGroup from '../form/CheckboxGroup.svelte';
	import SegmentedControl from '../form/SegmentedControl.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import { refresh, visibility, visibilityOff } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { REVIEW_LABELS, runActions } from './run-actions.ts';
	import { reviewInputFrom, reviewOutcome, reviewProblem } from './review-form.ts';

	type Flag = 'noErrors' | 'outputError' | 'softwareError';
	type Output = 'files' | 'stdout' | 'stderr' | 'log';

	let {
		run,
		listed,
		service,
		reviewer = false,
		admin = false,
		title = `Run ${run.runId}`,
		onchange,
		onsignedout,
		onclose
	}: {
		run: RunRef;
		/**
		 * Whether the leaderboard shows the run, as the list knows it. The run's own review can say
		 * something else, because its evaluations have reviews of their own.
		 */
		listed?: Pick<RunReview, 'published' | 'blinded'>;
		/** Pass `getRunService` from `#lib/data`. */
		service: () => Promise<RunService>;
		/** The viewer reviews the task's runs: shows the review form. */
		reviewer?: boolean;
		/** The viewer is a TIRA admin: may publish and blind the run. */
		admin?: boolean;
		title?: string;
		/** Called after a change was saved, with the run's new review. */
		onchange?: (review: RunReview) => void;
		onsignedout?: () => void;
		onclose: () => void;
	} = $props();

	const inspection = new Resource<RunInspection>(
		async () => {
			const loaded = await (await service()).inspectRun(run);
			return listed
				? {
						...loaded,
						review: {
							...loaded.review,
							published: listed.published,
							blinded: listed.blinded
						}
					}
				: loaded;
		},
		(reason) => {
			if (isSignedOut(reason)) onsignedout?.();
		}
	);
	onMount(() => void inspection.load());

	const review = $derived(inspection.value?.review);
	const allowed = $derived(
		review && runActions({ ...review, review: review.state }, { reviewer, admin })
	);

	// The form starts with the stored review once it has loaded, and keeps what the reviewer enters.
	let input: ReviewInput | undefined = $state();
	$effect(() => {
		if (review && !input) input = reviewInputFrom(review);
	});
	let attempted = $state(false);
	const problem = $derived(input && reviewProblem(input));

	let busy: 'review' | 'publish' | 'blind' | undefined = $state();
	let failure: string | undefined = $state();

	let output: Output = $state('files');
	const outputOptions: readonly { value: Output; label: string }[] = [
		{ value: 'files', label: 'Files' },
		{ value: 'stdout', label: 'Output' },
		{ value: 'stderr', label: 'Errors' },
		{ value: 'log', label: 'TIRA log' }
	];

	const FLAGS: readonly { value: Flag; label: string }[] = [
		{ value: 'noErrors', label: 'No errors' },
		{ value: 'outputError', label: 'Output error (missing, extra or invalid output)' },
		{ value: 'softwareError', label: 'Software error' }
	];

	function toggle(flag: Flag) {
		if (input) input = { ...input, [flag]: !input[flag] };
	}

	/** Runs a change of the run; the review shown follows the backend's answer. */
	async function change(
		kind: NonNullable<typeof busy>,
		action: (service: RunService) => Promise<void>,
		next: (review: RunReview) => RunReview
	) {
		if (busy || !review) return;
		busy = kind;
		failure = undefined;
		try {
			await action(await service());
			const changed = next(review);
			inspection.update((current) => ({ ...current, review: changed }));
			onchange?.(changed);
		} catch (reason) {
			failure = describeFailure(reason);
			if (isSignedOut(reason)) onsignedout?.();
		} finally {
			busy = undefined;
		}
	}

	function saveReview() {
		attempted = true;
		if (!input || problem) return;
		const saved = input;
		void change(
			'review',
			(s) => s.saveReview(run, saved),
			(current) => ({
				...current,
				state: reviewOutcome(saved),
				noErrors: saved.noErrors,
				invalidOutput: saved.outputError,
				missingOutput: false,
				extraneousOutput: false,
				otherErrors: saved.softwareError,
				comment: saved.comment
			})
		);
	}

	function setPublished(published: boolean) {
		void change(
			'publish',
			(s) => s.setPublished(run, published),
			(current) => ({ ...current, published })
		);
	}

	function setBlinded(blinded: boolean) {
		void change(
			'blind',
			(s) => s.setBlinded(run, blinded),
			(current) => ({ ...current, blinded })
		);
	}

	function outputText(current: RunInspection, which: Exclude<Output, 'files'>) {
		return which === 'stdout'
			? current.stdout
			: which === 'stderr'
				? current.stderr
				: current.tiraLog;
	}
</script>

<Modal {title} {onclose}>
	{#if inspection.status.kind === 'failed'}
		<div class="failure" role="alert">
			<p>{inspection.status.message}</p>
			<Button
				label="Try again"
				icon={refresh}
				variant="outlined"
				onclick={() => void inspection.load()}
			/>
		</div>
	{:else if !inspection.value || !review || !allowed || !input}
		<div class="loading" aria-busy="true">
			<span class="sr-only">Loading the run…</span>
			<Skeleton width="16rem" height="1.5rem" block />
			<Skeleton width="70%" block />
			<Skeleton height="12rem" block />
		</div>
	{:else}
		{@const current = inspection.value}
		<div class="layout">
			<section class="review" aria-labelledby="review-heading">
				<h3 id="review-heading">Review</h3>
				<dl class="facts">
					<div>
						<dt>State</dt>
						<dd>{REVIEW_LABELS[review.state]}</dd>
					</div>
					<div>
						<dt>Visibility</dt>
						<dd>
							{review.published ? 'Published on the leaderboard' : 'Not published'}{review.blinded
								? ', output and scores hidden from the team'
								: ''}
						</dd>
					</div>
					{#if review.reviewer}
						<div>
							<dt>Reviewer</dt>
							<dd>{review.reviewer}{review.reviewedAt ? `, ${review.reviewedAt}` : ''}</dd>
						</div>
					{/if}
					{#if !allowed.review && review.comment}
						<div>
							<dt>Comment</dt>
							<dd class="comment">{review.comment}</dd>
						</div>
					{/if}
				</dl>

				{#if allowed.review}
					<form
						class="form"
						onsubmit={(event) => {
							event.preventDefault();
							saveReview();
						}}
					>
						<CheckboxGroup
							label="Findings"
							options={FLAGS}
							checked={(flag) => input?.[flag] ?? false}
							ontoggle={toggle}
						/>
						<TextAreaField label="Comment" bind:value={input.comment} rows={2} />
						{#if attempted && problem}
							<p class="problem" role="alert">{problem}</p>
						{:else}
							<p class="hint">
								Saving marks the run as <strong>{REVIEW_LABELS[reviewOutcome(input)]}</strong>.
							</p>
						{/if}
						<div>
							<Button
								label={busy === 'review' ? 'Saving…' : 'Save review'}
								disabled={!!busy}
								onclick={saveReview}
							/>
						</div>
					</form>
				{/if}

				{#if allowed.publish || allowed.blind}
					<div class="toggles">
						{#if allowed.publish}
							<Button
								label={review.published ? 'Unpublish' : 'Publish'}
								icon={review.published ? visibilityOff : visibility}
								variant="outlined"
								disabled={!!busy}
								onclick={() => setPublished(!review.published)}
							/>
						{/if}
						{#if allowed.blind}
							<Button
								label={review.blinded
									? 'Show output and scores to the team'
									: 'Hide output and scores from the team'}
								variant="outlined"
								disabled={!!busy}
								onclick={() => setBlinded(!review.blinded)}
							/>
						{/if}
					</div>
				{/if}
				{#if allowed.review && !allowed.publish}
					<p class="hint">
						Only TIRA admins can publish the run or hide its output and scores. Ask them once your
						review is saved.
					</p>
				{/if}
				{#if failure}<p class="problem" role="alert">{failure}</p>{/if}
			</section>

			<section class="output" aria-labelledby="output-heading">
				<div class="output-head">
					<h3 id="output-heading">What the run wrote</h3>
					<SegmentedControl label="Shown output" options={outputOptions} bind:value={output} />
				</div>
				{#if output === 'files'}
					{#if current.files.length > 0}
						<pre class="text" aria-label="Files">{current.files.join('\n')}</pre>
					{:else}
						<p class="muted">The files are hidden from you, or the run wrote none.</p>
					{/if}
				{:else}
					{@const text = outputText(current, output)}
					{#if text === undefined}
						<p class="muted">Hidden: the run's output on this dataset is not shown to its team.</p>
					{:else if text === ''}
						<p class="muted">Empty.</p>
					{:else}
						<pre class="text">{text}</pre>
					{/if}
				{/if}

				{#if Object.keys(current.runtime).length > 0}
					<h3>How it ran</h3>
					<dl class="facts">
						{#each Object.entries(current.runtime) as [name, value] (name)}
							<div>
								<dt>{name}</dt>
								<dd>{value}</dd>
							</div>
						{/each}
					</dl>
				{/if}
			</section>
		</div>
	{/if}
</Modal>

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(16rem, 22rem) minmax(0, 1fr);
		gap: 2rem;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
	}

	h3 {
		margin: 0;
		font-size: 1rem;
	}

	.facts {
		display: grid;
		gap: 0.5rem;
		margin: 0;
	}

	.facts div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: 0.5rem;
	}

	dt {
		color: var(--color-text-muted);
		font-size: 0.875rem;
		overflow-wrap: anywhere;
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.comment {
		white-space: pre-wrap;
	}

	.form,
	.toggles {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-outline-variant);
	}

	.toggles {
		flex-flow: row wrap;
		gap: 0.5rem;
	}

	.hint,
	.muted {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.problem {
		margin: 0;
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.output-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
	}

	.text {
		margin: 0;
		max-height: 28rem;
		overflow: auto;
		padding: 0.75rem 1rem;
		border-radius: 0.5rem;
		background: var(--color-surface-low);
		font-family: ui-monospace, monospace;
		font-size: 0.8125rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.loading {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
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

	@media (width < 760px) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
