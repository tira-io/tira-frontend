<!--
	@component
	A labelled row of short links to pages of the same kind, e.g. the editions of an event.
-->
<script module lang="ts">
	import type { ResolvedPathname } from '$app/types';

	export interface LinkChip {
		readonly label: string;
		readonly href: ResolvedPathname;
		/** Tooltip with more than fits on the chip. */
		readonly title?: string;
		/** The link leads to the page it is on. */
		readonly current?: boolean;
	}
</script>

<script lang="ts">
	import Link from './Link.svelte';

	let { label, links }: { label: string; links: readonly LinkChip[] } = $props();

	const id = $props.id();
</script>

<nav aria-labelledby={id}>
	<span {id} class="label">{label}</span>
	<ul>
		{#each links as link (link.href)}
			<li>
				<Link href={link.href} title={link.title} aria-current={link.current ? 'page' : undefined}>
					{link.label}
				</Link>
			</li>
		{/each}
	</ul>
</nav>

<style>
	nav,
	ul {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
	}

	nav {
		max-width: var(--content-max-width);
		margin-block: 0.75rem;
	}

	.label {
		margin-right: 0.25rem;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ul :global(a) {
		display: block;
		padding: 0.125rem 0.75rem;
		border-radius: 1rem;
		background: var(--color-surface-mid);
		color: var(--color-text);
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.5rem;
		text-decoration: none;
	}

	ul :global(a:hover) {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	ul :global(a[aria-current='page']) {
		background: var(--color-primary);
		color: var(--color-on-dark);
	}
</style>
