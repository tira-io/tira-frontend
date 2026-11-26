<!--
	@component
	Title, organizer, description and key figures of a task, or their loading state without `task`.
	`submit` is the task's Submit button, which depends on the viewer.
-->
<script lang="ts">
	import Button from '#lib/components/button/Button.svelte';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { calendar, database, openInNew, work } from '#lib/components/icons/icons.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import type { Task } from '#lib/data/index.ts';
	import type { Snippet } from 'svelte';

	let { task, submit }: { task?: Task; submit: Snippet } = $props();

	const facts = $derived(
		task
			? [
					{ icon: calendar, label: 'Years', value: task.year?.replace('-', '–') },
					{ icon: database, label: 'Datasets', value: task.datasetCount?.toLocaleString('en') },
					{ icon: work, label: 'Submissions', value: task.submissionCount?.toLocaleString('en') }
				].filter((fact) => fact.value !== undefined)
			: []
	);
</script>

<header class="header" aria-busy={!task}>
	<div class="about">
		<h1>
			{#if task}{task.name}{:else}<Skeleton width="18ch" />{/if}
		</h1>
		<!-- The organizer and the key figures share a line; the figures wrap below it when narrow. -->
		<div class="meta">
			{#if !task}
				<p class="byline"><Skeleton width="8ch" /></p>
			{:else if task.organizer}
				<p class="byline">by {task.organizer.name}</p>
			{/if}

			<ul class="facts" aria-label="Key figures">
				{#if !task}
					{#each ['Years', 'Datasets', 'Submissions'] as label (label)}
						<li><span class="fact-label">{label}</span> <Skeleton width="3rem" /></li>
					{/each}
				{:else}
					{#each facts as fact (fact.label)}
						<li>
							<Icon path={fact.icon} size={18} />
							<span class="fact-label">{fact.label}</span>
							<strong>{fact.value}</strong>
						</li>
					{/each}
				{/if}
			</ul>
		</div>

		{#if !task}
			<p class="description"><Skeleton width="min(40rem, 90%)" /></p>
		{:else if task.description}
			<p class="description">{task.description}</p>
		{/if}
	</div>

	<div class="actions">
		{@render submit()}
		{#if task?.website}
			<Button
				label="Task website"
				icon={openInNew}
				variant="outlined"
				externalHref={task.website}
			/>
		{/if}
	</div>
</header>

<style>
	.header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1rem 2rem;
		/* As wide as the tables below, so the buttons end where they end. */
		max-width: var(--content-max-width);
		margin-block: 1rem 0.75rem;
	}

	.about {
		flex: 1 1 32rem;
		min-width: 0;
	}

	h1 {
		margin: 0;
		font-size: 1.75rem;
		line-height: 2.25rem;
		overflow-wrap: anywhere;
	}

	/* Close under the title it belongs to, and set apart from the description below. */
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 2rem;
		margin-top: -0.125rem;
		color: var(--color-text-muted);
	}

	.byline {
		margin: 0;
	}

	.description {
		max-width: 48rem;
		margin: 1rem 0 0;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.facts li {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}

	.facts strong {
		color: var(--color-text);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
</style>
