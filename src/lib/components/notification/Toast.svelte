<!--
	@component
	One notification. A success or info closes itself after `AUTO_DISMISS_MS` and shows the time left
	as a bar; hovering or focusing it pauses the countdown. An error stays until it is dismissed.
-->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import { checkCircle, close, error as errorIcon, info } from '../icons/icons.ts';
	import { AUTO_DISMISS_MS, type Notification } from './notifications.svelte.ts';

	let { notification, ondismiss }: { notification: Notification; ondismiss: () => void } = $props();

	/** After the pointer leaves, a notification stays at least this long, so it can still be read. */
	const MIN_REMAINING_MS = 800;

	const ICONS = { success: checkCircle, info, error: errorIcon };

	/** Errors stay until the user closes them. */
	const isError = $derived(notification.kind === 'error');
	let paused = $state(false);

	let remaining = AUTO_DISMISS_MS;
	let startedAt = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function start(duration: number) {
		remaining = duration;
		startedAt = Date.now();
		timer = setTimeout(ondismiss, duration);
	}

	function pause() {
		paused = true;
		if (timer === undefined) return;
		clearTimeout(timer);
		timer = undefined;
		remaining -= Date.now() - startedAt;
	}

	function resume() {
		paused = false;
		if (isError || timer !== undefined) return;
		start(Math.max(MIN_REMAINING_MS, remaining));
	}

	onMount(() => {
		if (!isError) start(AUTO_DISMISS_MS);
	});
	onDestroy(() => clearTimeout(timer));
</script>

<div
	class="toast {notification.kind}"
	role={isError ? 'alert' : 'status'}
	onpointerenter={pause}
	onpointerleave={resume}
	onfocusin={pause}
	onfocusout={resume}
>
	<span class="icon" aria-hidden="true">
		<Icon path={ICONS[notification.kind]} />
	</span>
	<div class="text">
		<p class="title">{notification.title}</p>
		{#if notification.description}<p class="description">{notification.description}</p>{/if}
	</div>
	<button type="button" class="dismiss" aria-label="Dismiss notification" onclick={ondismiss}>
		<Icon path={close} size={22} />
	</button>
	{#if !isError}
		<span
			class={['progress', { paused }]}
			style:animation-duration="{AUTO_DISMISS_MS}ms"
			aria-hidden="true"
		></span>
	{/if}
</div>

<style>
	.toast {
		position: relative;
		display: grid;
		grid-template-columns: 2.5rem minmax(0, 1fr) 2.25rem;
		gap: 0 0.875rem;
		align-items: start;
		padding: 1rem 0.5rem 1rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
		box-shadow:
			0 12px 32px rgb(16 38 74 / 0.18),
			0 2px 6px rgb(16 38 74 / 0.1);
		overflow: hidden;
		pointer-events: auto;
	}

	.error {
		border-color: #edb3ae;
		background: #fff9f8;
	}

	.icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		background: var(--color-success-container);
		color: var(--color-success);
	}

	.info .icon {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.error .icon {
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.text {
		min-width: 0;
		padding-block-start: 1px;
	}

	.title,
	.description {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.title {
		font-weight: 700;
		line-height: 1.375rem;
	}

	.description {
		margin-block-start: 0.125rem;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.3rem;
	}

	.dismiss {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.25rem;
		height: 2.25rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.dismiss:hover {
		background: rgb(16 38 74 / 0.08);
	}

	.progress {
		position: absolute;
		inset: auto 0 0;
		height: 4px;
		background: var(--color-success);
		opacity: 0.55;
		transform-origin: left;
		animation: shrink linear forwards;
	}

	.info .progress {
		background: var(--color-primary);
	}

	.progress.paused {
		animation-play-state: paused;
	}

	@keyframes shrink {
		to {
			transform: scaleX(0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.progress {
			animation: none;
			transform: scaleX(0.62);
		}
	}
</style>
