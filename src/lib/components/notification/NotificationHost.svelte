<!--
	@component
	Shows the notifications of `notify` in the lower right corner. Mount it once, in the root layout.
-->
<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { fly } from 'svelte/transition';
	import { notifications } from './notifications.svelte.ts';
	import Toast from './Toast.svelte';

	const reducedMotion = new MediaQuery('prefers-reduced-motion: reduce');
</script>

<div class="toasts" aria-label="Notifications">
	{#each notifications.items as notification (notification.id)}
		<div transition:fly={{ x: 32, duration: reducedMotion.current ? 0 : 250 }}>
			<Toast {notification} ondismiss={() => notifications.dismiss(notification.id)} />
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		inset: auto 1.5rem 1.5rem auto;
		z-index: 50;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		width: min(25rem, calc(100vw - 2rem));
		/* Only the notifications take clicks, not the empty area around them. */
		pointer-events: none;
	}

	@media (width < 760px) {
		.toasts {
			inset: auto 1rem 1rem;
			width: auto;
		}
	}
</style>
