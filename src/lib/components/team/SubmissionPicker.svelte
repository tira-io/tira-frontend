<!--
	@component
	The team's software or upload groups as a row of links; the selected one is shown below it. Like
	the old frontend's choice of software, but each is a link (`?software=`), so it can be reloaded,
	opened in a new tab and shared within the team.
-->
<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let {
		label,
		items,
		selectedId,
		href
	}: {
		/** Names the list for assistive technology, e.g. "Your Docker software". */
		label: string;
		items: readonly { readonly id: string; readonly name: string; readonly note?: string }[];
		selectedId?: string;
		href: (id: string) => ResolvedPathname;
	} = $props();
</script>

<nav aria-label={label}>
	<ul>
		{#each items as item (item.id)}
			<li>
				<a href={href(item.id)} aria-current={item.id === selectedId ? 'page' : undefined}>
					{item.name || item.id}
					{#if item.note}<span class="note">{item.note}</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 2.25rem;
		max-width: 100%;
		padding: 0.25rem 0.875rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.125rem;
		color: var(--color-text);
		font-size: 0.875rem;
		font-weight: 600;
		text-decoration: none;
		overflow-wrap: anywhere;
	}

	a:hover {
		background: var(--color-surface-low);
	}

	a[aria-current='page'] {
		border-color: var(--color-primary);
		background: var(--color-primary-tint-subtle);
		color: var(--color-primary);
	}

	.note {
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 500;
	}
</style>
