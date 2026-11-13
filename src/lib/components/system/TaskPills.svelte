<!--
	@component
	The tasks of a system as pills that link to the tasks.

	Task IDs can be long (`generative-ai-authorship-verification-panclef-2026`) and a system can have
	many tasks. So in a table row (`limit`) the pills stay on one line: each pill is at most `15rem`
	wide and is shortened in the middle, because IDs differ at the end (`generative-ai-…-panclef-2026`,
	see `pill-text.ts`). The full ID stays the text, tooltip and accessible name. Pills shrink further
	when the column is narrow, and tasks beyond `limit` are summarised in a "+N" pill that links to
	the page listing all of them. Without `limit`, all pills are shown in full and wrap.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import Link from '../link/Link.svelte';
	import { splitForPill } from './pill-text.ts';

	let {
		taskIds,
		limit,
		moreHref
	}: {
		taskIds: readonly string[];
		/** Show at most this many pills on one line; the rest becomes "+N". */
		limit?: number;
		/** Where "+N" leads, e.g. the page of the system. */
		moreHref?: ResolvedPathname;
	} = $props();

	const shown = $derived(limit === undefined ? taskIds : taskIds.slice(0, limit));
	const hidden = $derived(taskIds.slice(shown.length));
	const moreLabel = $derived(`${hidden.length} more: ${hidden.join(', ')}`);
</script>

<ul class="pills" class:wrap={limit === undefined}>
	{#each shown as id (id)}
		{@const { head, tail } = splitForPill(id)}
		<li>
			<Link class="pill" href={resolve('/tasks/[id]', { id })} title={id}>
				<span class="head">{head}</span>{#if tail}<span class="tail">{tail}</span>{/if}
			</Link>
		</li>
	{/each}
	{#if hidden.length > 0}
		<li class="more">
			{#if moreHref}
				<Link class="pill" href={moreHref} title={moreLabel} aria-label={moreLabel}>
					+{hidden.length}
				</Link>
			{:else}
				<span class="pill" title={moreLabel} aria-label={moreLabel}>+{hidden.length}</span>
			{/if}
		</li>
	{/if}
</ul>

<style>
	.pills {
		display: flex;
		gap: 0.25rem;
		/* Room for the focus ring, which `overflow: hidden` would cut off. */
		margin: -3px;
		padding: 3px;
		overflow: hidden;
		list-style: none;
	}

	.wrap {
		flex-wrap: wrap;
	}

	li {
		display: flex;
		flex: 0 1 auto;
		/* Shrinks with the column, but keeps a few characters readable. */
		min-width: 3.5rem;
	}

	li.more {
		flex: none;
		min-width: 0;
	}

	.wrap li {
		max-width: 100%;
	}

	.pills :global(.pill) {
		display: flex;
		box-sizing: border-box;
		min-width: 0;
		max-width: 15rem;
		padding: 0 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 999px;
		background: var(--color-surface-raised);
		color: var(--color-primary);
		font-size: 0.75rem;
		line-height: 1.125rem;
		text-decoration: none;
		white-space: nowrap;
	}

	/* Shortened in the middle: the head gives way first, the tail always stays. */
	.head {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.tail {
		flex: none;
	}

	.wrap :global(.pill) {
		max-width: 100%;
	}

	.pills :global(a.pill:hover) {
		border-color: var(--color-primary);
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.more :global(.pill) {
		color: var(--color-text-muted);
	}
</style>
