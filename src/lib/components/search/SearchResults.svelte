<!--
	@component
	The results for a query: the best of every kind, or all of one kind to go through.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { SEARCH_KINDS, type SearchKind, type SearchService } from '#lib/data/search-service.ts';
	import { DATASET_VISIBILITY_LABELS } from '#lib/data/labels.ts';
	import { formatCount } from '#lib/format.ts';
	import { teamPath } from '#lib/paths.ts';
	import Button from '../button/Button.svelte';
	import { arrowForward, expandMore, list, refresh } from '../icons/icons.ts';
	import Link from '../link/Link.svelte';
	import PageSection from '../section/PageSection.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { varyingWidth } from '../skeleton/skeleton.ts';
	import TaskPills from '../system/TaskPills.svelte';
	import CellBadge from '../table/CellBadge.svelte';
	import LinkTabs from '../tabs/LinkTabs.svelte';
	import Highlight from './Highlight.svelte';
	import { RESULT_TEXT, SEARCH_KIND_INFO, searchPath } from './search-kinds.ts';
	import { Searcher } from './searcher.svelte.ts';

	let {
		query,
		kind,
		service
	}: {
		/** Contains at least one word. */
		query: string;
		/** Only this kind; all of them if absent. */
		kind?: SearchKind;
		service: () => Promise<SearchService>;
	} = $props();

	const PAGE_SIZE = 25;
	/** Of each kind, on the page with all of them. */
	const PREVIEW_SIZE = 5;

	const searcher = new Searcher(() => service(), PAGE_SIZE);
	const words = $derived(searcher.words);

	// Only another query starts a search: not a new kind, nor the results it writes. A derived value
	// does not count as changed while it is equal.
	const searched = $derived(query);
	$effect(() => {
		const next = searched;
		untrack(() => searcher.search(next));
	});

	/** The count of a kind, if it is known: not before the first results, nor after a failure. */
	const count = (of: SearchKind) => {
		const { status, total, hits } = searcher.groups[of];
		return status === 'ready' || hits.length > 0 ? total : undefined;
	};

	const tabs = $derived([
		{ label: 'All', icon: list, href: searchPath(query), current: !kind },
		...SEARCH_KINDS.map((of) => ({
			label: SEARCH_KIND_INFO[of].label,
			icon: SEARCH_KIND_INFO[of].icon,
			href: searchPath(query, of),
			current: kind === of,
			count: count(of)
		}))
	]);

	const shown = $derived(
		(kind ? [kind] : SEARCH_KINDS).filter((of) => {
			const { status, hits } = searcher.groups[of];
			return hits.length > 0 || status !== 'ready';
		})
	);
	const status = $derived(
		searcher.loading
			? 'Searching…'
			: searcher.total === 1
				? '1 result'
				: `${formatCount(searcher.total)} results`
	);
</script>

<LinkTabs label="Kinds of results" {tabs} />
<p class="sr-only" role="status">{status}</p>

{#each shown as of (of)}
	{@const group = searcher.groups[of]}
	{@const info = SEARCH_KIND_INFO[of]}
	{@const visible = kind ? group.hits.length : Math.min(PREVIEW_SIZE, group.hits.length)}
	<PageSection heading={info.label}>
		{#if of === 'task'}
			<ul aria-label={info.label}>
				{#each searcher.groups.task.hits.slice(0, visible) as task (task.id)}
					{@const text = RESULT_TEXT.task(task)}
					<li>
						<h3><Link href={text.href}><Highlight text={text.title} {words} /></Link></h3>
						<p class="meta">
							{#if text.detail}<span><Highlight text={text.detail} {words} /></span>{/if}
							{#if task.id !== task.name}<code><Highlight text={task.id} {words} /></code>{/if}
						</p>
						{@render excerpt(task.excerpt)}
					</li>
				{/each}
			</ul>
		{:else if of === 'system'}
			<ul aria-label={info.label}>
				{#each searcher.groups.system.hits.slice(0, visible) as system (RESULT_TEXT.system(system).key)}
					{@const text = RESULT_TEXT.system(system)}
					<li>
						<h3><Link href={text.href}><Highlight text={text.title} {words} /></Link></h3>
						<div class="meta">
							<Link href={teamPath(system.team)}><Highlight text={system.team} {words} /></Link>
							<div class="pills">
								<TaskPills taskIds={system.taskIds} limit={2} moreHref={text.href} />
							</div>
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<ul aria-label={info.label}>
				{#each searcher.groups.dataset.hits.slice(0, visible) as dataset (dataset.id)}
					{@const text = RESULT_TEXT.dataset(dataset)}
					<li>
						<h3><Link href={text.href}><Highlight text={text.title} {words} /></Link></h3>
						<p class="meta">
							<CellBadge text={DATASET_VISIBILITY_LABELS[dataset.visibility]} />
							<Link href={resolve('/tasks/[id]', { id: dataset.task.id })}>
								<Highlight text={dataset.task.name} {words} />
							</Link>
							{#if dataset.id !== dataset.name}
								<code><Highlight text={dataset.id} {words} /></code>
							{/if}
						</p>
						{@render excerpt(dataset.excerpt)}
					</li>
				{/each}
			</ul>
		{/if}

		{#if group.status === 'loading' && group.hits.length === 0}
			<ul aria-hidden="true">
				{#each { length: 3 }, index (index)}
					<li>
						<h3><Skeleton width={varyingWidth(index, 30, 60)} /></h3>
						<p class="meta"><Skeleton width={varyingWidth(index + 3, 20, 40)} /></p>
					</li>
				{/each}
			</ul>
		{:else if group.status === 'failed'}
			<div class="failed" role="alert">
				<p>{info.label} could not be searched. Check your connection and try again.</p>
				<Button
					label="Try again"
					icon={refresh}
					variant="outlined"
					onclick={() => searcher.more(of)}
				/>
			</div>
		{:else if kind && group.hits.length < group.total}
			<Button
				label="Show more"
				icon={expandMore}
				variant="outlined"
				disabled={group.status === 'loading'}
				onclick={() => searcher.more(of)}
			/>
		{:else if !kind && visible < group.total}
			<Button
				label="All {formatCount(group.total)} {info.label.toLowerCase()}"
				trailingIcon={arrowForward}
				variant="text"
				href={searchPath(query, of)}
			/>
		{/if}
	</PageSection>
{:else}
	<p>
		{#if kind && searcher.total > 0}
			No {SEARCH_KIND_INFO[kind].label.toLowerCase()} found for “{query}”, but there are
			<Link href={searchPath(query)}>other results</Link>.
		{:else}
			Nothing found for “{query}”. Every word has to occur, so try fewer or shorter ones.
		{/if}
	</p>
{/each}

{#snippet excerpt(text: string | undefined)}
	{#if text}<p class="excerpt"><Highlight {text} {words} /></p>{/if}
{/snippet}

<style>
	ul {
		margin: 0 0 0.75rem;
		padding: 0;
		list-style: none;
	}

	li {
		padding-block: 0.75rem;
		border-bottom: 1px solid var(--color-outline-variant);
	}

	h3 {
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		min-width: 0;
		margin: 0.125rem 0 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.meta code {
		overflow-wrap: anywhere;
	}

	/* The pills shorten themselves to the width they get. */
	.pills {
		flex: 1 1 14rem;
		min-width: 0;
	}

	.excerpt {
		margin: 0.25rem 0 0;
		font-size: 0.875rem;
		overflow-wrap: anywhere;
	}

	.failed p {
		margin: 0 0 0.75rem;
	}
</style>
