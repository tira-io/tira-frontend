<!--
	@component
	A modal dialog on the native `<dialog>` element: the browser traps focus, makes the page behind it
	inert, closes on Escape and returns focus to the trigger. The modal is open while it is mounted,
	so the owner renders it with `{#if open}` and drops its state by unmounting it.

	Layout, from top to bottom: a header (`title`, optional `nav`, close button), the content
	(`heading` stays fixed, `children` scrolls, optional `aside` sits beside both) and an optional
	`footer`. On small screens the modal fills the viewport. A `compact` modal, e.g. to confirm an
	action, is as tall as its content and stays a dialog on small screens.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { close } from '../icons/icons.ts';

	let {
		title,
		onclose,
		nav,
		heading,
		children,
		aside,
		footer,
		scrollKey,
		size = 'default'
	}: {
		title: string;
		/** Called when the user dismisses the modal, with the close button or Escape. */
		onclose: () => void;
		/** Shown between the title and the close button, e.g. a stepper. */
		nav?: Snippet;
		heading?: Snippet;
		children: Snippet;
		/** Context beside the content. Hidden on narrow screens. */
		aside?: Snippet;
		footer?: Snippet;
		/** The scroll position resets to the top whenever this value changes. */
		scrollKey?: unknown;
		size?: 'default' | 'compact';
	} = $props();

	const titleId = $props.id();

	function showModal(dialog: HTMLDialogElement) {
		dialog.showModal();
		return () => dialog.close();
	}

	function scrollToTopOnKeyChange(body: HTMLElement) {
		// Reading the key makes the attachment run again when it changes.
		void scrollKey;
		body.scrollTo({ top: 0 });
	}
</script>

<dialog
	class={{ compact: size === 'compact' }}
	aria-labelledby={titleId}
	{onclose}
	{@attach showModal}
>
	<header class="top">
		<h2 id={titleId} class="title">{title}</h2>
		{#if nav}<div class="nav">{@render nav()}</div>{/if}
		<button type="button" class="close" aria-label="Close" onclick={onclose}>
			<Icon path={close} />
		</button>
	</header>

	<div class="split">
		<div class="main">
			{#if heading}<div class="heading">{@render heading()}</div>{/if}
			<div class="body" {@attach scrollToTopOnKeyChange}>{@render children()}</div>
		</div>
		{#if aside}<aside class="aside">{@render aside()}</aside>{/if}
	</div>

	{#if footer}<footer class="foot">{@render footer()}</footer>{/if}
</dialog>

<style>
	dialog {
		width: min(80rem, calc(100% - 1rem));
		height: min(52rem, calc(100% - 1rem));
		max-width: none;
		max-height: none;
		padding: 0;
		border: 0;
		border-radius: 0.83rem;
		overflow: hidden;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: 0 12px 40px rgb(16 38 74 / 0.35);
	}

	dialog[open] {
		display: flex;
		flex-direction: column;
	}

	dialog.compact {
		width: min(32rem, calc(100% - 2rem));
		/* Not `auto`: a modal dialog is placed with both insets set, so `auto` would stretch it. */
		height: fit-content;
		max-height: calc(100% - 2rem);
	}

	dialog::backdrop {
		background: rgb(16 38 74 / 0.58);
	}

	/* The page behind a modal does not scroll. */
	:global(body:has(dialog[open])) {
		overflow: hidden;
	}

	.top {
		display: flex;
		flex: none;
		align-items: center;
		gap: 1.5rem;
		min-height: 3.5rem;
		padding: 0.375rem 0.5rem 0.375rem 1.5rem;
		border-bottom: 1px solid var(--color-outline-variant);
		background: var(--color-surface-low);
	}

	/* A long title (e.g. a task name) must not widen the modal beyond the screen. */
	.title {
		min-width: 0;
		margin: 0;
		overflow: hidden;
		font-size: 1.125rem;
		line-height: 1.5rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* A compact modal has no stepper beside the title, so the title wraps instead. */
	dialog.compact .title {
		padding-block: 0.5rem;
		overflow-wrap: anywhere;
		white-space: normal;
	}

	.nav {
		display: flex;
		flex: 1;
		justify-content: center;
		min-width: 0;
	}

	.close {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		margin-inline-start: auto;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.nav + .close {
		margin-inline-start: 0;
	}

	.close:hover {
		background: var(--color-primary-tint);
	}

	.split {
		display: flex;
		flex: 1 1 auto;
		min-height: 0;
	}

	.main {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		min-width: 0;
	}

	.heading {
		flex: none;
		padding: 1rem 1.5rem 0;
	}

	.body {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		gap: 0.5rem;
		min-height: 0;
		padding: 0.75rem 1.5rem 1rem;
		overflow-y: auto;
	}

	.aside {
		display: flex;
		flex: none;
		flex-direction: column;
		gap: 0.625rem;
		width: 16.5rem;
		padding: 1rem 0.875rem;
		border-inline-start: 1px solid var(--color-outline-variant);
		background: var(--color-surface);
		overflow-y: auto;
	}

	.foot {
		display: flex;
		flex: none;
		align-items: center;
		gap: 1rem;
		min-height: 3.75rem;
		padding: 0.5rem 0.83rem;
		border-top: 1px solid var(--color-outline-variant);
		background: var(--color-surface-raised);
	}

	@media (width < 1100px) {
		.aside {
			display: none;
		}

		.top {
			gap: 0.75rem;
			padding-inline-start: 1rem;
		}
	}

	@media (width < 720px) {
		dialog:not(.compact) {
			width: 100%;
			height: 100%;
			border-radius: 0;
			box-shadow: none;
		}

		.top {
			flex-wrap: wrap;
			gap: 0.25rem 0.5rem;
			padding: 0.25rem 0.5rem 0 0.75rem;
		}

		.title {
			font-size: 1.0625rem;
		}

		.nav {
			flex-basis: 100%;
			order: 3;
			justify-content: stretch;
		}

		.heading {
			padding: 0.75rem 0.75rem 0;
		}

		.body {
			padding: 0.625rem 0.75rem 1rem;
		}

		.foot {
			padding: 0.5rem 0.75rem;
			gap: 0.5rem;
		}
	}
</style>
