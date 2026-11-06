<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { rememberCount, rememberedCount } from '#lib/components/skeleton/skeleton.ts';

	type Stat = {
		value: number;
		label: string;
		qualifier?: string;
		href?: ResolvedPathname;
	};

	let {
		items,
		loading = false
	}: {
		/** While loading, the values are ignored and shown as placeholders. */
		items: Stat[];
		loading?: boolean;
	} = $props();

	const format = (value: number) => value.toLocaleString('en').replaceAll(',', ' ');

	// A placeholder as wide as the number was last time, so the row does not move when it arrives.
	const placeholderWidth = (item: Stat) => `${rememberedCount(`stat:${item.label}`, 3, 12)}ch`;
	$effect(() => {
		if (loading) return;
		for (const item of items) rememberCount(`stat:${item.label}`, format(item.value).length);
	});
</script>

<dl class="stats" aria-busy={loading}>
	{#each items as item (item.label)}
		<div class="stat">
			<dt>
				{#if item.href}
					<Link href={item.href}>
						{#if item.qualifier}<span class="qualifier">{item.qualifier}</span>{/if}{item.label}
					</Link>
				{:else}
					{#if item.qualifier}<span class="qualifier">{item.qualifier}</span>{/if}{item.label}
				{/if}
			</dt>
			<dd>
				{#if loading}
					<span class="sr-only">Loading</span>
					<Skeleton width={placeholderWidth(item)} />
				{:else}
					{format(item.value)}
				{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	.stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.75rem;
		margin: 0;
	}

	.stat {
		display: flex;
		flex-direction: column-reverse;
		padding: 0.75rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		line-height: 1.25;
	}

	dd {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 600;
	}

	dt {
		color: var(--color-text-muted);
	}

	dt :global(a) {
		color: inherit;
		text-decoration: none;
	}

	@media (width >= 760px) {
		.stats {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 1.5rem;
		}

		.stat {
			flex-direction: row-reverse;
			justify-content: flex-end;
			align-items: baseline;
			gap: 0.375rem;
			padding: 0;
			border: 0;
			background: none;
		}

		dd {
			font-size: inherit;
		}

		dt :global(a) {
			color: var(--color-primary);
			text-decoration: underline;
		}

		dt :global(a:hover) {
			text-decoration: underline;
		}
	}

	@media (width < 760px) {
		.qualifier {
			display: none;
		}
	}
</style>
