<!--
	@component
	The views of a page as tabs. They are pages with their own URL, so they are links, not ARIA tabs.
	`end` goes right of them on the same line, e.g. the buttons of the page; on phones above them.
-->
<script module lang="ts">
	import type { ResolvedPathname } from '$app/types';

	export interface LinkTab {
		readonly label: string;
		readonly icon: string;
		readonly href: ResolvedPathname;
		readonly current: boolean;
		/** How many items the view has, shown after the label. */
		readonly count?: number;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatCount } from '#lib/format.ts';
	import Icon from '../icons/Icon.svelte';

	let {
		label,
		tabs,
		end
	}: {
		/** Names the navigation for assistive technology, e.g. "Task views". */
		label: string;
		tabs: readonly LinkTab[];
		end?: Snippet;
	} = $props();
</script>

<div class="bar">
	<nav aria-label={label} class={{ many: tabs.length > 3 }}>
		<ul>
			{#each tabs as tab (tab.label)}
				<li>
					<a href={tab.href} aria-current={tab.current ? 'page' : undefined}>
						<Icon path={tab.icon} size={18} />
						{tab.label}
						{#if tab.count !== undefined}<span class="count">{formatCount(tab.count)}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
	{#if end}<div class="end">{@render end()}</div>{/if}
</div>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1rem;
		border-bottom: 1px solid var(--color-outline-variant);
		/* Wider than this, the tabs would be far from the content on large screens. */
		max-width: var(--content-max-width);
	}

	nav {
		flex: 1 1 auto;
		min-width: 0;
		overflow-x: auto;
	}

	.end {
		display: flex;
		flex: none;
		flex-wrap: wrap;
		gap: 0.75rem;
	}

	ul {
		display: flex;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 0.75rem;
		border-bottom: 3px solid transparent;
		color: var(--color-text-muted);
		font-weight: 600;
		white-space: nowrap;
		text-decoration: none;
	}

	a:hover {
		background: var(--color-surface-low);
		color: var(--color-text);
	}

	a[aria-current='page'] {
		border-bottom-color: var(--color-primary);
		color: var(--color-primary);
	}

	.count {
		padding: 0 0.5rem;
		border-radius: 0.625rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.75rem;
		line-height: 1.25rem;
	}

	/* Three views fit next to each other on a 375px phone; four only smaller and without icons. */
	@media (width < 760px) {
		/* The tabs need the whole width: the buttons go above them. */
		.bar {
			flex-direction: column-reverse;
			align-items: stretch;
			gap: 0.75rem;
		}

		ul {
			gap: 0;
		}

		a {
			gap: 0.25rem;
			padding-inline: 0.5rem;
		}

		.many a {
			padding-inline: 0.375rem;
			font-size: 0.875rem;
		}

		.many a :global(svg) {
			display: none;
		}
	}
</style>
