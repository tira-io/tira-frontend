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
		/** Turns the tab into a menu: instead of a page, it offers a choice, e.g. of a team. */
		readonly menu?: {
			readonly label: string;
			readonly items: readonly { value: string; label: string; current: boolean }[];
			readonly onselect: (value: string) => void;
		};
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatCount } from '#lib/format.ts';
	import Icon from '../icons/Icon.svelte';
	import { expandMore } from '../icons/icons.ts';
	import { belowLeftEdge } from '../popover/position.ts';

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

	const id = $props.id();
	let position = $state({ top: 0, left: 0 });

	function place(event: ToggleEvent) {
		const panel = event.currentTarget as HTMLElement;
		const button = panel.parentElement?.querySelector('.tab');
		if (event.newState === 'open' && button) position = belowLeftEdge(button, { panel, gapPx: 0 });
	}

	// The menu also opens when hovering its tab, and closes shortly after the pointer left it.
	let closing: ReturnType<typeof setTimeout> | undefined;

	// Not `popovertarget`: that toggles, so a click on the tab opened by hovering would close it.
	function open(button: HTMLElement) {
		const panel = button.parentElement?.querySelector<HTMLElement>('[popover]');
		if (panel && !panel.matches(':popover-open')) panel.showPopover();
	}

	function hover(event: MouseEvent, open: boolean) {
		clearTimeout(closing);
		const panel = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('[popover]');
		if (!panel) return;
		if (open) {
			if (!panel.matches(':popover-open')) panel.showPopover();
		} else {
			closing = setTimeout(() => panel.hidePopover(), 150);
		}
	}
</script>

<div class="bar">
	<nav aria-label={label} class={{ many: tabs.length > 3 }}>
		<ul>
			{#each tabs as tab (tab.label)}
				<li
					onmouseenter={(event) => hover(event, true)}
					onmouseleave={(event) => hover(event, false)}
				>
					{#if tab.menu}
						{@const menu = tab.menu}
						<button
							type="button"
							class="tab"
							aria-haspopup="menu"
							onclick={(event) => open(event.currentTarget)}
							aria-current={tab.current ? 'page' : undefined}
						>
							<Icon path={tab.icon} size={18} />
							{tab.label}
							<Icon path={expandMore} size={18} />
						</button>
						<div
							id="{id}-{tab.label}"
							popover="auto"
							class="panel"
							style:top="{position.top}px"
							style:left="{position.left}px"
							ontoggle={place}
						>
							<ul aria-label={menu.label}>
								{#each menu.items as item (item.value)}
									<li>
										<button
											type="button"
											aria-current={item.current ? 'true' : undefined}
											onclick={(event) => {
												event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
												menu.onselect(item.value);
											}}
										>
											{item.label}
										</button>
									</li>
								{/each}
							</ul>
						</div>
					{:else}
						<a href={tab.href} aria-current={tab.current ? 'page' : undefined}>
							<Icon path={tab.icon} size={18} />
							{tab.label}
							{#if tab.count !== undefined}<span class="count">{formatCount(tab.count)}</span>{/if}
						</a>
					{/if}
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

	li {
		display: flex;
		align-items: center;
	}

	a,
	.tab {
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

	a:hover,
	.tab:hover {
		background: var(--color-surface-low);
		color: var(--color-text);
	}

	a[aria-current='page'],
	.tab[aria-current='page'] {
		border-bottom-color: var(--color-primary);
		color: var(--color-primary);
	}

	.tab {
		border-top: 0;
		border-inline: 0;
		background: none;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.panel {
		position: fixed;
		inset: auto;
		min-width: 12rem;
		margin: 0;
		padding: 0.25rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		box-shadow: var(--shadow-popup);
	}

	.panel li {
		display: block;
	}

	.panel button {
		width: 100%;
		padding: 0.5rem 0.75rem;
		border: 0;
		border-radius: 0.375rem;
		background: none;
		color: var(--color-text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	.panel button:hover,
	.panel button:focus-visible {
		background: var(--color-primary-container);
	}

	.panel button[aria-current='true'] {
		color: var(--color-primary);
		font-weight: 600;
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
