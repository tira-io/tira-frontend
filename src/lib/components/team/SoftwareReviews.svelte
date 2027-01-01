<!--
	@component
	The automatic reviews (e.g. by an LLM agent) of a software, for TIRA admins, in a box that is collapsed
	and says how many there are: the verdict, what the
	reviewer wrote, and the ZIP with the complete review.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import Button from '#lib/components/button/Button.svelte';
	import { download } from '#lib/components/icons/icons.ts';
	import { getSoftwareReviewService } from '#lib/data/index.ts';
	import type { SoftwareId, SoftwareReview } from '#lib/data/model.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { describeFailure } from '../admin/failure.ts';

	let { softwareId }: { softwareId: SoftwareId } = $props();

	let reviews: SoftwareReview[] | undefined = $state.raw();
	let failure = $state('');

	onMount(async () => {
		try {
			reviews = await (await getSoftwareReviewService()).list(softwareId);
		} catch (reason) {
			failure = describeFailure(reason);
		}
	});

	async function save(review: SoftwareReview) {
		try {
			const file = await (await getSoftwareReviewService()).download(softwareId, review.id);
			const link = document.createElement('a');
			link.href = URL.createObjectURL(file);
			link.download = `review-${review.id}.zip`;
			link.click();
			URL.revokeObjectURL(link.href);
		} catch (reason) {
			notify.error({
				title: 'The review could not be downloaded',
				description: describeFailure(reason)
			});
		}
	}

	const title = $derived(
		reviews
			? `${reviews.length} Automatic ${reviews.length === 1 ? 'Review' : 'Reviews'}`
			: 'Automatic Reviews'
	);

	const VERDICTS = {
		no_concerns: 'No concerns',
		needs_human_review: 'Needs human review'
	} as const;
</script>

<details>
	<summary>{title}</summary>
	{#if failure}
		<p class="muted" role="alert">{failure}</p>
	{:else if !reviews}
		<p class="muted">Loading…</p>
	{:else if reviews.length === 0}
		<p class="muted">This software has no automatic review yet.</p>
	{:else}
		<ul>
			{#each reviews as review (review.id)}
				<li>
					<div class="head">
						<span class={['verdict', review.verdict]}>{VERDICTS[review.verdict]}</span>
						<strong>{review.title}</strong>
						{#if review.reviewedAt}<span class="muted">
								{formatDateTime(review.reviewedAt)}
							</span>{/if}
						<Button
							label="Download"
							icon={download}
							variant="outlined"
							onclick={() => save(review)}
						/>
					</div>
					{#if review.comment}<p class="comment">{review.comment}</p>{/if}
					{#if Object.keys(review.details).length > 0}
						<dl>
							{#each Object.entries(review.details) as [key, value] (key)}
								<dt>{key}</dt>
								<dd>{value}</dd>
							{/each}
						</dl>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</details>

<style>
	details {
		padding: 1.25rem 1.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
	}

	summary {
		cursor: pointer;
		font-size: 1.125rem;
		font-weight: 600;
	}

	p {
		margin: 1rem 0 0;
	}

	ul {
		display: grid;
		margin-top: 1rem;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 0.75rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.5rem;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
	}

	.head :global(button) {
		margin-left: auto;
	}

	.verdict {
		padding: 0 0.5rem;
		border-radius: 0.625rem;
		font-size: 0.75rem;
		line-height: 1.25rem;
		font-weight: 600;
	}

	.no_concerns {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.needs_human_review {
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.comment {
		margin: 0.5rem 0 0;
		white-space: pre-line;
	}

	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 0.25rem 1rem;
		margin: 0.5rem 0 0;
		font-size: 0.875rem;
	}

	dt,
	.muted {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
