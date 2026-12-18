<!--
	@component
	The tasks of an event that ran on TIRA, as cards that lead to them. Shows its loading state
	without `tasks`.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Task } from '#lib/data/index.ts';
	import Icon from '../icons/Icon.svelte';
	import { chevronRight } from '../icons/icons.ts';
	import Link from '../link/Link.svelte';
	import PageSection from '../section/PageSection.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { varyingWidth } from '../skeleton/skeleton.ts';

	let { tasks }: { tasks?: readonly Task[] } = $props();
</script>

<PageSection heading="Tasks on TIRA">
	<ul aria-busy={!tasks}>
		{#if tasks}
			{#each tasks as { id, name, description } (id)}
				<li>
					<div class="text">
						<strong><Link href={resolve('/tasks/[id]', { id })}>{name}</Link></strong>
						{#if description}<span class="description">{description}</span>{/if}
					</div>
					<span class="chevron"><Icon path={chevronRight} size={20} /></span>
				</li>
			{/each}
		{:else}
			{#each { length: 4 }, index (index)}
				<li aria-hidden="true">
					<div class="text">
						<strong><Skeleton width={varyingWidth(index, 45, 85)} /></strong>
						<span class="description"><Skeleton width={varyingWidth(index + 4, 60, 95)} /></span>
					</div>
				</li>
			{/each}
		{/if}
	</ul>
</PageSection>

<style>
	/* As many columns as fit, so wide screens need fewer rows. */
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(19rem, 100%), 1fr));
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
		/* The cards take the width there is; long descriptions do not make the page wider. */
		contain: inline-size;
	}

	li {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.5rem 0.5rem 0.5rem 0.875rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.625rem;
		background: var(--color-surface-raised);
	}

	li:has(:global(a)):hover {
		border-color: var(--color-primary);
		background: var(--color-primary-tint-subtle);
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	strong {
		display: block;
		font-weight: 600;
		line-height: 1.375rem;
		overflow-wrap: anywhere;
	}

	/* The link covers the whole card. */
	strong :global(a)::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}

	strong :global(a:focus-visible) {
		outline: none;
	}

	strong :global(a:focus-visible)::after {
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
		line-height: 1.25rem;
	}

	.chevron {
		display: flex;
		flex: none;
		color: var(--color-primary);
	}
</style>
