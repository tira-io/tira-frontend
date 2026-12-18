<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '#lib/components/button/Button.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import EventPapers from '#lib/components/events/EventPapers.svelte';
	import EventTasks from '#lib/components/events/EventTasks.svelte';
	import EntityHeader, { type Fact } from '#lib/components/header/EntityHeader.svelte';
	import { article, calendar, list, openInNew, place } from '#lib/components/icons/icons.ts';
	import GrowingContent from '#lib/components/layout/GrowingContent.svelte';
	import LinkChips from '#lib/components/link/LinkChips.svelte';
	import type { Publication, Task, TiraEvent } from '#lib/data/index.ts';
	import { formatLocation } from '#lib/events/events.ts';
	import { formatCount, formatDayRange } from '#lib/format.ts';
	import type { PageProps } from './$types';

	type Content = {
		event: TiraEvent;
		editions: TiraEvent[];
		tasks: Task[];
		papers: Publication[];
	};

	let { data }: PageProps = $props();

	function factsFor(content?: Content): Fact[] {
		const { event, tasks, papers } = content ?? {};
		return [
			{ icon: calendar, label: 'Dates', value: event?.dates && formatDayRange(event.dates) },
			{ icon: place, label: 'Location', value: event?.location && formatLocation(event.location) },
			{ icon: list, label: 'Tasks', value: tasks && formatCount(tasks.length) },
			{ icon: article, label: 'Papers', value: papers && formatCount(papers.length) }
		];
	}

	const editionLinks = (editions: TiraEvent[], current: TiraEvent) =>
		editions.map(({ id, name, year }) => ({
			label: String(year),
			href: resolve('/events/[id]', { id }),
			title: name,
			current: id === current.id
		}));
</script>

<svelte:head>
	{#await data.content}
		<title>Loading event · TIRA</title>
	{:then { event }}
		<title>{event.name} · TIRA</title>
	{:catch}
		<title>Event · TIRA</title>
	{/await}
</svelte:head>

{#await data.content}
	{@render body()}
{:then content}
	<!-- Another edition starts with all of its papers, not with the type chosen before. -->
	{#key content.event.id}{@render body(content)}{/key}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The event, or its loading state when `content` is undefined. -->
{#snippet body(content?: Content)}
	{@const event = content?.event}
	<div class="container container--fluid">
		<GrowingContent>
			<EntityHeader
				title={event?.name}
				byline={event?.fullName}
				facts={factsFor(content)}
				description={event?.description}
				logo={event?.logo}
			>
				{#snippet actions()}
					{#if event?.website}
						<Button
							label="Event website"
							icon={openInNew}
							variant="outlined"
							externalHref={event.website}
						/>
					{/if}
				{/snippet}
			</EntityHeader>

			{#if content && content.editions.length > 1}
				<LinkChips
					label="{content.event.series} editions"
					links={editionLinks(content.editions, content.event)}
				/>
			{/if}

			{#if !content || content.tasks.length > 0}
				<EventTasks tasks={content?.tasks} />
			{/if}

			<EventPapers {event} papers={content?.papers} />
		</GrowingContent>
	</div>
{/snippet}
