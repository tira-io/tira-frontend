<!--
	@component
	A page of the Admin area: its title, one sentence on what it is for, the page's actions on the
	right, then the content. If its data fails to load, the reason and a retry replace the content.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '../button/Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { error as errorIcon, refresh } from '../icons/icons.ts';
	import type { Resource } from './resource.svelte.ts';

	let {
		title,
		heading,
		description,
		actions,
		resource,
		children
	}: {
		title: string;
		/** The content of the heading if it is more than the `title`, e.g. with a link. */
		heading?: Snippet;
		description?: string;
		actions?: Snippet;
		/** The data the content shows. */
		resource?: Resource<unknown>;
		children?: Snippet;
	} = $props();

	const failure = $derived(
		resource?.status.kind === 'failed' ? resource.status.message : undefined
	);
</script>

<section class="section">
	<header>
		<div class="text">
			<h2>
				{#if heading}{@render heading()}{:else}{title}{/if}
			</h2>
			{#if description}<p>{description}</p>{/if}
		</div>
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</header>
	{#if failure}
		<div class="failure" role="alert">
			<Icon path={errorIcon} size={22} />
			<p>{failure}</p>
			<Button
				label="Try again"
				icon={refresh}
				variant="outlined"
				onclick={() => void resource?.load()}
			/>
		</div>
	{:else if children}
		{@render children()}
	{/if}
</section>

<style>
	.section {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		min-width: 0;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 0.75rem 1.5rem;
	}

	.text {
		max-width: 44rem;
	}

	h2 {
		margin: 0;
		font-size: 1.375rem;
		line-height: 1.75rem;
		letter-spacing: -0.3px;
	}

	p {
		margin: 0.125rem 0 0;
		color: var(--color-text-muted);
		line-height: 1.4rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border-radius: 1rem;
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.failure p {
		flex: 1;
		min-width: 12rem;
		margin: 0;
		color: inherit;
	}
</style>
