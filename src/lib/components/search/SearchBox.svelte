<!--
	@component
	The search field of the header with suggestions: the best tasks, systems and datasets while the
	user types. Enter opens the search page, arrow keys and Enter a suggestion (ARIA combobox with a
	grouped listbox). The suggestions are links, so they also open in a new tab.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { SEARCH_KINDS, type SearchKind, type SearchService } from '#lib/data/search-service.ts';
	import { formatCount } from '#lib/format.ts';
	import { wordsOf } from '#lib/text.ts';
	import Icon from '../icons/Icon.svelte';
	import { arrowForward, close, search } from '../icons/icons.ts';
	import Link from '../link/Link.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import Highlight from './Highlight.svelte';
	import { RESULT_TEXT, SEARCH_KIND_INFO, searchPath, type ResultText } from './search-kinds.ts';
	import { Searcher } from './searcher.svelte.ts';

	let {
		query = '',
		service,
		label = 'Search TIRA',
		placeholder = 'Search tasks, systems and datasets',
		tone = 'dark'
	}: {
		/** The query of the page, e.g. on the search page. The field follows it. */
		query?: string;
		service: () => Promise<SearchService>;
		label?: string;
		placeholder?: string;
		/** The background the field is on. */
		tone?: 'dark' | 'light';
	} = $props();

	const SUGGESTIONS_PER_KIND = 4;
	const DEBOUNCE_MS = 150;

	const id = $props.id();
	const listId = `${id}-list`;
	const optionId = (index: number) => `${id}-option-${index}`;

	// Not reactive: the function stays the same for the life of the component.
	const searcher = new Searcher(() => service(), SUGGESTIONS_PER_KIND);

	let input: HTMLInputElement | undefined;
	let value = $derived(query);
	/** The user is typing or came back to the field; Escape and leaving it close the suggestions. */
	let open = $state(false);
	/** The option chosen with the arrow keys; -1 is the field itself, where Enter searches. */
	let active = $state(-1);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const text = $derived(value.trim());
	const expanded = $derived(open && wordsOf(text).length > 0);

	type Group = { kind: SearchKind; status: string; total: number; options: Option[] };
	type Option = ResultText & { index: number };

	/** The suggestions by kind, numbered throughout for the arrow keys. */
	const groups = $derived.by((): Group[] => {
		let index = 0;
		return SEARCH_KINDS.map((kind) => {
			const { status, total } = searcher.groups[kind];
			return { kind, status, total, options: texts(kind).map((t) => ({ ...t, index: index++ })) };
		});
	});
	const allIndex = $derived(groups.reduce((sum, { options }) => sum + options.length, 0));
	const nothing = $derived(!searcher.loading && searcher.total === 0);
	const status = $derived(
		!expanded || searcher.loading
			? ''
			: searcher.total === 1
				? '1 result'
				: `${searcher.total} results`
	);

	function texts<Kind extends SearchKind>(kind: Kind): ResultText[] {
		return searcher.groups[kind].hits.map((hit) => RESULT_TEXT[kind](hit));
	}

	function show(delay = 0) {
		open = true;
		active = -1;
		clearTimeout(timer);
		if (wordsOf(text).length === 0) searcher.search('');
		else if (delay) timer = setTimeout(() => searcher.search(text), delay);
		else searcher.search(text);
	}

	function hide() {
		open = false;
		active = -1;
		clearTimeout(timer);
	}

	function clear() {
		value = '';
		show();
		input?.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			if (wordsOf(text).length === 0) return;
			event.preventDefault();
			if (!open) return show();
			// Around the options (the last one is "all results") and the field.
			const count = allIndex + 2;
			active = ((active + 1 + (event.key === 'ArrowDown' ? 1 : count - 1)) % count) - 1;
		} else if (event.key === 'Enter' && expanded && active >= 0) {
			event.preventDefault();
			// A click, so the router handles it like any other link.
			document.getElementById(optionId(active))?.click();
		} else if (event.key === 'Escape' && expanded) {
			// Only closes the suggestions; pressed again, the browser empties the field.
			event.preventDefault();
			hide();
		}
	}

	/** Keeps the option chosen with the arrow keys in view while the list scrolls. */
	function scrollIntoViewIfActive(index: number) {
		return (option: HTMLElement) => {
			if (index === active) option.scrollIntoView({ block: 'nearest' });
		};
	}

	$effect(() => () => clearTimeout(timer));
</script>

<form
	class={['search', tone]}
	role="search"
	action={resolve('/search')}
	onsubmit={(event) => {
		if (!text) event.preventDefault();
		hide();
	}}
	onfocusout={(event) => {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide();
	}}
>
	<div class="field">
		<label class="control" for={id}>
			<Icon path={search} size={22} />
			<span class="sr-only">{label}</span>
		</label>

		<input
			bind:this={input}
			bind:value
			{id}
			type="search"
			name="q"
			role="combobox"
			aria-expanded={expanded}
			aria-controls={listId}
			aria-autocomplete="list"
			aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
			autocomplete="off"
			spellcheck="false"
			{placeholder}
			onfocus={() => searcher.prepare()}
			onclick={() => {
				if (!open) show();
			}}
			oninput={() => show(DEBOUNCE_MS)}
			{onkeydown}
		/>

		{#if value}
			<button type="button" class="clear" aria-label="Clear search" onclick={clear}>
				<Icon path={close} size={20} />
			</button>
		{/if}
	</div>

	<span class="sr-only" role="status">{status}</span>

	{#if expanded}
		<!-- Pressing the mouse on a suggestion must not take the focus from the field first. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="panel" onmousedown={(event) => event.preventDefault()}>
			<div id={listId} role="listbox" aria-label="Suggestions" aria-busy={searcher.loading}>
				{#each groups as group (group.kind)}
					{@const info = SEARCH_KIND_INFO[group.kind]}
					{#if group.options.length > 0 || group.status !== 'ready'}
						<div role="group" aria-labelledby="{id}-{group.kind}">
							<div class="kind" id="{id}-{group.kind}">
								{info.label}
								{#if group.total > 0}<span class="total">{formatCount(group.total)}</span>{/if}
							</div>
							{#each group.options as option (option.key)}
								<Link
									id={optionId(option.index)}
									class={['option', { active: option.index === active }]}
									role="option"
									aria-selected={option.index === active}
									tabindex={-1}
									href={option.href}
									onclick={hide}
									{@attach scrollIntoViewIfActive(option.index)}
								>
									<Icon path={info.icon} size={18} />
									<span class="title" title={option.title}>
										<Highlight text={option.title} words={searcher.words} />
									</span>
									<span class="detail">
										<Highlight text={option.detail} words={searcher.words} />
									</span>
								</Link>
							{:else}
								{#if group.status === 'failed'}
									<p class="note">{info.label} could not be searched.</p>
								{:else}
									<p class="note"><Skeleton width="60%" /></p>
								{/if}
							{/each}
						</div>
					{/if}
				{/each}

				{#if nothing && groups.every(({ status }) => status === 'ready')}
					<p class="note">Nothing found for “{text}”.</p>
				{/if}

				<Link
					id={optionId(allIndex)}
					class={['option all', { active: active === allIndex }]}
					role="option"
					aria-selected={active === allIndex}
					tabindex={-1}
					href={searchPath(text)}
					onclick={hide}
					{@attach scrollIntoViewIfActive(allIndex)}
				>
					<Icon path={arrowForward} size={18} />
					<span class="title">All results for “{text}”</span>
				</Link>
			</div>
		</div>
	{/if}
</form>

<style>
	.search {
		position: relative;
	}

	.field {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		height: 2.75rem;
		padding-inline: 1rem;
		border-radius: 1.375rem;
		background: var(--color-surface-mid);
		color: var(--color-text-muted);
		transition: background-color 0.15s;
	}

	.dark .field {
		--focus-ring: var(--color-accent-on-dark);
		background: rgb(255 255 255 / 0.1);
		color: var(--color-on-dark-muted);
	}

	@media (prefers-reduced-motion: reduce) {
		.field {
			transition: none;
		}
	}

	.dark .field:hover {
		background: rgb(255 255 255 / 0.16);
	}

	.field:focus-within,
	.dark .field:focus-within {
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
		background: var(--color-surface-raised);
		color: var(--color-text-muted);
	}

	.control {
		display: flex;
		align-items: center;
		flex: none;
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
	}

	input:focus-visible {
		outline: none;
	}

	input::placeholder {
		color: inherit;
		opacity: 0.85;
	}

	input::-webkit-search-cancel-button {
		appearance: none;
	}

	.clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		margin-right: -0.5rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.clear:hover {
		background: rgb(127 127 127 / 0.15);
	}

	/* Wider than the field, but within the window; lined up with its right end like the field. */
	.panel {
		position: absolute;
		z-index: 30;
		top: calc(100% + 0.5rem);
		right: 0;
		box-sizing: border-box;
		width: max(100%, min(34rem, 100vw - 2 * var(--container-padding)));
		max-height: min(36rem, 100dvh - var(--header-height) - 2rem);
		padding: 0.5rem;
		overflow-y: auto;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		box-shadow: var(--shadow-popup);
		color: var(--color-text);
	}

	.kind {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		padding: 0.5rem 0.625rem 0.25rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.total {
		font-weight: 400;
	}

	.panel :global(.option) {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.4375rem 0.625rem;
		border-radius: 0.5rem;
		color: var(--color-text);
		font-size: 0.9375rem;
		text-decoration: none;
	}

	.panel :global(.option svg) {
		flex: none;
		color: var(--color-text-muted);
	}

	.panel :global(.option:hover) {
		background: var(--color-surface-low);
	}

	.panel :global(.option.active) {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.panel :global(.option.all) {
		margin-top: 0.375rem;
		color: var(--color-primary);
		font-weight: 600;
	}

	.title,
	.detail {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.title {
		flex: 0 1 auto;
	}

	/* The name matters more: what it belongs to gives way first. */
	.detail {
		flex: 1 9999 4rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		text-align: right;
	}

	.note {
		margin: 0;
		padding: 0.4375rem 0.625rem;
		color: var(--color-text-muted);
		font-size: 0.9375rem;
	}

	/* 16px text, so iOS does not zoom in on focus. */
	@media (width < 760px) {
		input {
			font-size: 1rem;
		}
	}
</style>
