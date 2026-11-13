<!--
	@component
	A featured task on the start page: organizer, name, description and its numbers. Without a
	`task`, it is the loading placeholder of the same size.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Task } from '#lib/data/index.ts';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { varyingWidth } from '../skeleton/skeleton.ts';

	let {
		task,
		index = 0
	}: {
		task?: Task;
		/** Position in the list, to vary the placeholder widths. */
		index?: number;
	} = $props();

	const count = (value: number, noun: string) => `${value} ${noun}${value === 1 ? '' : 's'}`;
</script>

{#if task}
	{@const organizer = task.organizer?.name}
	<article class="card">
		{#if organizer}
			<p class="organizer">
				<span class="avatar" aria-hidden="true">{organizer.charAt(0).toUpperCase()}</span>
				{organizer}
			</p>
		{/if}
		<h3><a href={resolve('/tasks/[id]', { id: task.id })}>{task.name}</a></h3>
		{#if task.description}<p class="description">{task.description}</p>{/if}
		<p class="chips">
			<!-- Unknown counts and zeros are left out: "0 systems" says nothing about an open task. -->
			{#if task.datasetCount}
				<span class="chip">{count(task.datasetCount, 'dataset')}</span>
			{/if}
			{#if task.submissionCount}
				<span class="chip">{count(task.submissionCount, 'system')}</span>
			{/if}
		</p>
	</article>
{:else}
	<div class="card" aria-hidden="true">
		<p class="organizer"><Skeleton width="6rem" /></p>
		<h3><Skeleton width={varyingWidth(index, 55, 90)} /></h3>
		<p class="description">
			<Skeleton block width="100%" />
			<Skeleton block width={varyingWidth(index + 3, 40, 75)} />
		</p>
		<p class="chips"><Skeleton width="10rem" height="1.875rem" /></p>
	</div>
{/if}

<style>
	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
		padding: 1.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.5rem;
		background: var(--color-surface-raised);
	}

	article.card:hover {
		border-color: var(--color-primary);
		box-shadow: 0 2px 10px rgb(16 38 74 / 0.1);
	}

	.organizer {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		font-weight: 600;
	}

	.avatar {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-weight: 700;
	}

	h3 {
		margin: 0;
		font-size: 1.375rem;
		line-height: 1.75rem;
		letter-spacing: -0.0125rem;
	}

	h3 a {
		color: var(--color-text);
	}

	/* The whole card is the link's target area; the link itself stays the one focusable element. */
	h3 a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}

	.description {
		flex: 1;
		margin: 0;
		color: var(--color-text-muted);
		font-size: 1rem;
		line-height: 1.5rem;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		height: 1.875rem;
		padding: 0 0.75rem;
		border-radius: 0.9375rem;
		background: var(--color-surface-mid);
		font-size: 0.875rem;
		font-weight: 500;
	}

	@media (width < 760px) {
		.card {
			gap: 0.625rem;
			padding: 1.125rem;
			border-radius: 1.25rem;
		}

		h3 {
			font-size: 1.25rem;
			line-height: 1.625rem;
		}

		.description {
			font-size: 0.9375rem;
			line-height: 1.375rem;
		}
	}
</style>
