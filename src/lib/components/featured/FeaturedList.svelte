<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { varyingWidth } from '#lib/components/skeleton/skeleton.ts';

	type Featured = { id: string; name: string; description: string; href: ResolvedPathname };

	let {
		items,
		heading,
		loading = false,
		placeholders = 6
	}: {
		items: Featured[];
		heading: string;
		/** Shows `placeholders` cards of the same size instead of `items`. */
		loading?: boolean;
		placeholders?: number;
	} = $props();
	const headingId = $props.id();
</script>

<section aria-labelledby={headingId} aria-busy={loading}>
	<h2 id={headingId}>{heading}</h2>

	<ul>
		{#if loading}
			{#each { length: placeholders }, index (index)}
				<li class="placeholder" aria-hidden="true">
					<strong><Skeleton width={varyingWidth(index, 45, 85)} /></strong>
					<span class="description">
						<Skeleton block width={varyingWidth(index + 7, 85, 100)} />
						<Skeleton block width={varyingWidth(index + 3, 30, 65)} />
					</span>
				</li>
			{/each}
		{:else}
			{#each items as item (item.id)}
				<li>
					<strong><a href={item.href} title={item.name}>{item.name}</a></strong>
					<span class="description">{item.description}</span>
				</li>
			{/each}
		{/if}
	</ul>
</section>

<style>
	section {
		container: featured / inline-size;
	}

	h2 {
		margin-block: 1rem 0.5rem;
		font-size: 1rem;
		line-height: 1.5rem;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-auto-rows: 1fr;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.875rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-low);
	}

	li:not(.placeholder):hover {
		border-color: var(--color-primary);
		background: var(--color-surface-mid);
	}

	strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	a {
		color: var(--color-text);
	}

	a:hover {
		text-decoration: none;
	}

	a::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}

	a:focus-visible {
		outline: none;
	}

	a:focus-visible::after {
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
	}

	.description {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		line-height: 1.4;
	}

	@media (width >= 760px) {
		ul {
			gap: 0.5rem;
		}

		li {
			gap: 0.125rem;
			padding: 0.5rem 0.75rem;
			border-radius: 0.625rem;
		}

		strong {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.description {
			line-height: 1.35;
		}

		/* In a narrow column, e.g. next to a table, the cards stack as a list. */
		@container featured (width < 36rem) {
			ul {
				grid-template-columns: minmax(0, 1fr);
			}
		}
	}

	@media (width < 760px) {
		ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		li {
			justify-content: center;
			min-height: 4.5rem;
			padding-block: 1rem;
		}

		.description {
			display: none;
		}

		li:nth-child(n + 5) {
			display: none;
		}
	}
</style>
