<!--
	@component
	A menu with the HTML code that embeds the shown chart on another website, ready to copy. The
	embedded chart shows public results only and stays up to date with the leaderboard.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onDestroy } from 'svelte';
	import type { ChartKind } from '#lib/leaderboard/compare.ts';
	import { withQuery } from '#lib/paths.ts';
	import Button from '../button/Button.svelte';
	import { CopyFeedback } from '../files/copy.svelte.ts';
	import Icon from '../icons/Icon.svelte';
	import { check, code, contentCopy, expandMore, openInNew } from '../icons/icons.ts';
	import { belowRightEdge } from '../popover/position.ts';
	import { chartQuery, EMBED_HEIGHTS, embedSnippet, type EmbedHeight } from './embed.ts';

	let {
		taskId,
		datasetId,
		systems,
		kind,
		family,
		title
	}: {
		taskId: string;
		datasetId: string | undefined;
		systems: readonly string[];
		kind: ChartKind;
		family?: string;
		title: string;
	} = $props();

	const id = $props.id();
	const feedback = new CopyFeedback();
	onDestroy(() => feedback.dispose());

	let button: HTMLButtonElement | undefined;
	let panel: HTMLDivElement | undefined;
	let position = $state({ top: 0, right: 0 });
	let heightKey: EmbedHeight = $state('medium');

	const src = $derived(
		new URL(
			withQuery(
				resolve('/embed/tasks/[id]/compare/[[dataset]]', {
					id: encodeURIComponent(taskId),
					dataset: datasetId === undefined ? undefined : encodeURIComponent(datasetId)
				}),
				chartQuery({ systems, kind, family })
			),
			page.url.origin
		).href
	);
	const height = $derived(
		EMBED_HEIGHTS.find((option) => option.key === heightKey)?.height ?? EMBED_HEIGHTS[1].height
	);
	const snippet = $derived(embedSnippet({ src, title, height }));

	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !button) return;
		position = belowRightEdge(button, { panel });
	}
</script>

<button bind:this={button} type="button" class="trigger" popovertarget={id}>
	<Icon path={code} size={18} />
	Embed
	<Icon path={expandMore} size={18} />
</button>

<div
	bind:this={panel}
	{id}
	popover="auto"
	class="panel"
	role="dialog"
	aria-labelledby="{id}-title"
	style:top="{position.top}px"
	style:right="{position.right}px"
	ontoggle={place}
>
	<h2 id="{id}-title">Embed this chart</h2>
	<p class="hint">
		Paste the code into any web page. The chart shows public results only and stays up to date with
		the leaderboard.
	</p>

	<fieldset class="segmented">
		<legend>Height</legend>
		{#each EMBED_HEIGHTS as option (option.key)}
			<label>
				<input type="radio" name="{id}-height" value={option.key} bind:group={heightKey} />
				{option.label}
			</label>
		{/each}
	</fieldset>

	<label class="code-label" for="{id}-code">HTML code</label>
	<textarea
		id="{id}-code"
		readonly
		rows="9"
		spellcheck="false"
		value={snippet}
		onfocus={(event) => event.currentTarget.select()}></textarea>

	<div class="buttons">
		<Button
			label={feedback.copied ? 'Copied' : 'Copy code'}
			icon={feedback.copied ? check : contentCopy}
			onclick={() => feedback.copy(snippet)}
		/>
		<Button label="Preview" icon={openInNew} variant="text" externalHref={src} />
	</div>
	<span class="sr-only" aria-live="polite">{feedback.copied ? 'Embed code copied' : ''}</span>
</div>

<style>
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.375rem 0.375rem 0.375rem 0.625rem;
		border: 0;
		border-radius: 1rem;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.trigger:hover {
		background: var(--color-primary-container);
	}

	.panel {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		width: min(28rem, calc(100vw - 1rem));
		margin: 0;
		padding: 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: var(--shadow-popup);
		font-size: 0.8125rem;
	}

	h2 {
		margin: 0 0 0.25rem;
		font-size: 1rem;
	}

	.hint {
		margin: 0 0 0.75rem;
		color: var(--color-text-muted);
	}

	.segmented {
		display: inline-flex;
		margin: 0 0 0.75rem;
		padding: 0;
		border: 1px solid var(--color-outline);
		border-radius: 1rem;
		overflow: hidden;
	}

	.segmented legend {
		float: left;
		align-self: center;
		padding: 0 0.75rem;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
	}

	.segmented label {
		display: inline-flex;
		align-items: center;
		height: 2rem;
		padding: 0 0.75rem;
		border-left: 1px solid var(--color-outline);
		font-weight: 600;
		cursor: pointer;
	}

	.segmented label:has(input:checked) {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.segmented label:has(input:focus-visible) {
		outline: 3px solid var(--focus-ring);
		outline-offset: -3px;
	}

	.segmented input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.code-label {
		display: block;
		margin-bottom: 0.25rem;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
	}

	textarea {
		display: block;
		box-sizing: border-box;
		width: 100%;
		padding: 0.5rem 0.625rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.5rem;
		background: var(--color-surface-low);
		color: var(--color-text);
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 0.75rem;
		line-height: 1.45;
		white-space: pre;
		resize: vertical;
	}

	textarea:focus-visible {
		outline: 3px solid var(--focus-ring);
		outline-offset: 1px;
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
