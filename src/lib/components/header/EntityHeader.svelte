<!--
	@component
	The top of a page about one thing, e.g. a task or an event: its logo, title, who it is by, key
	figures, a description and, unless the page puts them elsewhere, buttons. Without `title` it shows its loading state, with placeholders
	for the labels in `facts`.
-->
<script module lang="ts">
	import type { ResolvedPathname } from '$app/types';

	export interface Fact {
		readonly label: string;
		/** SVG path of a 24x24 icon from `icons.ts`. */
		readonly icon: string;
		/** A fact without a value is unknown and left out. */
		readonly value?: string;
		readonly href?: ResolvedPathname;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { openInNew } from '../icons/icons.ts';
	import Link from '../link/Link.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';

	let {
		title,
		byline,
		bylineHref,
		website,
		facts,
		description,
		logo,
		actions
	}: {
		title?: string;
		/** E.g. "by PAN". */
		byline?: string;
		/** Where the byline leads to, e.g. the forum group of the organizer. */
		bylineHref?: string;
		/** The website of the thing, linked after the byline. */
		website?: { label: string; href: string };
		facts: readonly Fact[];
		/** Plain text. */
		description?: string;
		/** URL of a logo, shown next to the title. It repeats the title, so screen readers skip it. */
		logo?: string;
		actions?: Snippet;
	} = $props();

	const isLoading = $derived(title === undefined);
	const shownFacts = $derived(facts.filter((fact) => isLoading || fact.value !== undefined));
</script>

<header aria-busy={isLoading}>
	<div class="identity">
		{#if logo}
			<div class="logo"><img src={logo} alt="" decoding="async" /></div>
		{/if}
		<div class="about">
			<h1>
				{#if isLoading}<Skeleton width="18ch" />{:else}{title}{/if}
			</h1>
			<!-- The byline and the key figures share a line; the figures wrap below it when narrow. -->
			<div class="meta">
				{#if isLoading}
					<p class="byline"><Skeleton width="8ch" /></p>
				{:else if byline}
					<p class="byline">
						{#if bylineHref}
							<a href={bylineHref} target="_blank" rel="external noopener noreferrer">{byline}</a>
						{:else}
							{byline}
						{/if}
						{#if website}
							·
							<a href={website.href} target="_blank" rel="external noopener noreferrer">
								{website.label}
								<Icon path={openInNew} size={14} />
							</a>
						{/if}
					</p>
				{/if}

				<ul class="facts" aria-label="Key figures">
					{#each shownFacts as fact (fact.label)}
						<li>
							{#if isLoading}
								<span>{fact.label}</span>
								<Skeleton width="3rem" />
							{:else}
								<Icon path={fact.icon} size={18} />
								<span>{fact.label}</span>
								<strong>
									{#if fact.href}<Link href={fact.href}>{fact.value}</Link>{:else}{fact.value}{/if}
								</strong>
							{/if}
						</li>
					{/each}
				</ul>
			</div>
		</div>
	</div>

	{#if actions}<div class="actions">{@render actions()}</div>{/if}

	<!-- Below title and buttons, so it has the whole width. -->
	{#if isLoading}
		<p class="description"><Skeleton width="min(40rem, 90%)" /></p>
	{:else if description}
		<p class="description">{description}</p>
	{/if}
</header>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 1rem 2rem;
		/* As wide as the tables below, so the buttons end where they end. */
		max-width: var(--content-max-width);
		margin-block: 1rem 0.75rem;
	}

	.identity {
		display: flex;
		flex: 1 1 32rem;
		align-items: center;
		gap: 1.25rem;
		min-width: 0;
	}

	/*
	 * A tile of a fixed size: the title does not move while the image loads, and logos of any shape
	 * look alike. Logos are made for white backgrounds, so the tile is white.
	 */
	.logo {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 7.5rem;
		height: 4.5rem;
		padding: 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
	}

	.logo img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}

	.about {
		flex: 1;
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

	.byline a :global(svg) {
		vertical-align: -2px;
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

	/* A row of its own, justified; hyphens keep the gaps between words small. */
	.description {
		flex: 1 0 100%;
		margin: 0;
		text-align: justify;
		hyphens: auto;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}

	@media (width < 760px) {
		/* Next to a title of several lines, the logo stays at the top. */
		.identity {
			align-items: flex-start;
			gap: 0.875rem;
		}

		.logo {
			width: 5rem;
			height: 3.5rem;
			padding: 0.375rem;
			border-radius: 0.625rem;
		}
	}
</style>
