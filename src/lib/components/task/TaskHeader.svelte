<!--
	@component
	Title, organizer, event, description and key figures of a task, or their loading state without
	`task`. `submit` is the task's Submit button, which depends on the viewer.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import Button from '#lib/components/button/Button.svelte';
	import EntityHeader, { type Fact } from '#lib/components/header/EntityHeader.svelte';
	import { calendar, database, openInNew, work } from '#lib/components/icons/icons.ts';
	import type { Task, TiraEvent } from '#lib/data/index.ts';
	import { formatCount } from '#lib/format.ts';

	let {
		task,
		event,
		submit
	}: {
		task?: Task;
		/** The event the task was part of. Its name says the year, so it replaces the years. */
		event?: TiraEvent;
		submit: Snippet;
	} = $props();

	const facts = $derived<Fact[]>([
		event
			? {
					icon: calendar,
					label: 'Event',
					value: event.name,
					href: resolve('/events/[id]', { id: event.id })
				}
			: { icon: calendar, label: 'Years', value: task?.year?.replace('-', '–') },
		{ icon: database, label: 'Datasets', value: formatKnownCount(task?.datasetCount) },
		{ icon: work, label: 'Submissions', value: formatKnownCount(task?.submissionCount) }
	]);

	/** An unknown count stays unknown, so its fact is left out. */
	function formatKnownCount(count?: number) {
		return count === undefined ? undefined : formatCount(count);
	}
</script>

<EntityHeader
	title={task?.name}
	byline={task?.organizer && `by ${task.organizer.name}`}
	{facts}
	description={task?.description}
>
	{#snippet actions()}
		{@render submit()}
		{#if task?.website}
			<Button
				label="Task website"
				icon={openInNew}
				variant="outlined"
				externalHref={task.website}
			/>
		{/if}
	{/snippet}
</EntityHeader>
