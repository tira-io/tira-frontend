<script lang="ts">
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import type { Crumb } from './breadcrumbs.ts';

	let { items, fluid = false }: { items: Crumb[]; fluid?: boolean } = $props();
</script>

<nav aria-label="Breadcrumb" class={{ section: items.length <= 2 }}>
	<ol class={['container', { 'container--fluid': fluid }]}>
		{#each items as item, index (item.href)}
			<li>
				{#if index === items.length - 1}
					<span aria-current="page">
						{#if item.loading}
							<span class="sr-only">Loading</span><Skeleton width="14ch" />
						{:else}
							{item.label}
						{/if}
					</span>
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
