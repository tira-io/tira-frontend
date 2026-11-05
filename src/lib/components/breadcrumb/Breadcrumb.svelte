<script lang="ts">
	import Link from '#lib/components/link/Link.svelte';
	import type { Crumb } from './breadcrumbs.ts';

	let { items, fluid = false }: { items: Crumb[]; fluid?: boolean } = $props();
</script>

<nav aria-label="Breadcrumb" class:section={items.length <= 2}>
	<ol class="container" class:container--fluid={fluid}>
		{#each items as item, index (item.href)}
			<li>
				{#if index === items.length - 1}
					<span aria-current="page">{item.label}</span>
				{:else}
					<Link href={item.href}>{item.label}</Link>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	nav {
		background: var(--color-surface);
	}

	/* On small screens a top-level page needs no trail, its heading already says where the user is. */
	@media (width < 760px) {
		nav.section {
			display: none;
		}
	}

	ol {
		display: flex;
		flex-wrap: wrap;
		gap: 0 0.5rem;
		margin-block: 0;
		padding-block: 0.75rem;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.5rem;
		min-width: 0;
	}

	li + li::before {
		content: '/';
		content: '/' / '';
		color: var(--color-outline);
	}

	[aria-current='page'] {
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}
</style>
