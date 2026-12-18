<!--
	@component
	A part of a page with a heading, and optionally a note or controls at the end of its line.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		heading,
		id,
		description,
		aside,
		children
	}: {
		heading: string;
		/** Anchor for links to the section. */
		id?: string;
		/** Explains the content, below the heading. */
		description?: string;
		aside?: Snippet;
		children: Snippet;
	} = $props();

	const headingId = $props.id();
</script>

<section {id} aria-labelledby={headingId}>
	<div class="head">
		<div>
			<h2 id={headingId}>{heading}</h2>
			{#if description}<p>{description}</p>{/if}
		</div>
		{#if aside}<div class="aside">{@render aside()}</div>{/if}
	</div>
	{@render children()}
</section>

<style>
	section {
		max-width: var(--content-max-width);
		margin-block: 1.75rem;
		scroll-margin-top: 1rem;
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 0.5rem 1rem;
		margin-bottom: 0.75rem;
	}

	h2 {
		margin: 0;
		font-size: 1rem;
		line-height: 1.5rem;
	}

	p {
		margin: 0;
		font-size: 0.875rem;
	}

	p,
	.aside {
		color: var(--color-text-muted);
	}

	.aside {
		min-width: 0;
		font-size: 0.8125rem;
	}
</style>
