<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import GrowingContent from '#lib/components/layout/GrowingContent.svelte';
	import Link from '#lib/components/link/Link.svelte';
	import {
		linksColumn,
		titleColumn,
		venueColumn,
		yearColumn
	} from '#lib/components/publications/columns.ts';
	import PublicationTable from '#lib/components/publications/PublicationTable.svelte';
	import PageSection from '#lib/components/section/PageSection.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import type { Publication, TiraEvent } from '#lib/data/index.ts';
	import { papersByRelation, publicationsPath } from '#lib/events/publications.ts';
	import { formatCount, formatDayRange } from '#lib/format.ts';
	import type { PageProps } from './$types';

	type Content = { event: TiraEvent; papers: Publication[] };

	let { data }: PageProps = $props();

	const overviewColumns = [titleColumn(), yearColumn(), linksColumn()];
	const otherColumns = [titleColumn(), venueColumn(), yearColumn(), linksColumn()];

	/** `, Sep 21–24, 2026 in Jena`, as far as it is known. */
	function whenAndWhere({ dates, location }: TiraEvent): string {
		const known = [dates && formatDayRange(dates), location && `in ${location.city}`];
		const text = known.filter(Boolean).join(' ');
		return text && `, ${text}`;
	}

	const citingNote = (count: number) =>
		`${formatCount(count)} ${count === 1 ? 'paper cites' : 'papers cite'} the overview papers`;
</script>

{#await data.content}
	{@render body()}
{:then content}
	{#if content}
		{@render body(content)}
	{:else}
		<p class="empty">This task is not linked to an event, so no papers are known.</p>
	{/if}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The papers of the task's event, or their loading state when `content` is undefined. -->
{#snippet body(content?: Content)}
	{@const papers = content && papersByRelation(content.papers, content.event.id)}
	<GrowingContent>
		<div class="note">
			{#if content}
				{@const { event } = content}
				<p>
					These papers are linked to this task through its event,
					<strong>
						<Link href={resolve('/events/[id]', { id: event.id })}>{event.name}</Link>
					</strong>{whenAndWhere(event)}.
				</p>
				<strong><Link href={publicationsPath(event)}>Open in Publications</Link></strong>
			{:else}
				<Skeleton width="min(36rem, 90%)" />
			{/if}
		</div>

		<PageSection heading="Overview papers">
			<PublicationTable
				columns={overviewColumns}
				publications={papers?.overview}
				placeholderRows={2}
				label="Overview papers"
				searchable={false}
				emptyText="No overview papers yet."
			/>
		</PageSection>
		{#if content && papers}
			{@render others('Participant papers', papers.participant, content.event)}
			{@render others(
				'Citing papers',
				papers.citing,
				content.event,
				citingNote(papers.citing.length)
			)}
		{/if}
	</GrowingContent>
{/snippet}

<!-- The first papers of a longer list, if there are any; the catalog of publications has the rest. -->
{#snippet others(heading: string, papers: Publication[], event: TiraEvent, note?: string)}
	{#if papers.length > 0}
		<PageSection {heading}>
			{#snippet aside()}{note}{/snippet}
			<PublicationTable
				columns={otherColumns}
				publications={papers}
				label={heading}
				searchable={false}
				limit={5}
				more={{ label: 'Show all', href: publicationsPath(event) }}
			/>
		</PageSection>
	{/if}
{/snippet}

<style>
	.note {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 1rem;
		max-width: var(--content-max-width);
		padding: 0.625rem 1rem;
		border-radius: 0.75rem;
		background: var(--color-surface-low);
		font-size: 0.875rem;
	}

	.note p {
		margin: 0;
	}

	.note strong {
		font-weight: 600;
	}

	.empty {
		color: var(--color-text-muted);
	}
</style>
