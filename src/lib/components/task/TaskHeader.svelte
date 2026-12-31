<!--
	@component
	Title, organizer, event, description and key figures of a task, or their loading state without
	`task`. Its buttons stand next to the tabs of the task's views (`TaskTabs`).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import EntityHeader, { type Fact } from '#lib/components/header/EntityHeader.svelte';
	import { calendar, database, work } from '#lib/components/icons/icons.ts';
	import type { Task, TiraEvent } from '#lib/data/index.ts';
	import { formatCount } from '#lib/format.ts';
	import { organizerGroupUrl } from '#lib/links.ts';

	let {
		task,
		event
	}: {
		task?: Task;
		/** The event the task was part of. Its name says the year, so it replaces the years. */
		event?: TiraEvent;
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
	bylineHref={task?.organizer && organizerGroupUrl(task.organizer.id)}
	website={task?.website ? { label: 'Website', href: task.website } : undefined}
	{facts}
	description={task?.description}
/>
