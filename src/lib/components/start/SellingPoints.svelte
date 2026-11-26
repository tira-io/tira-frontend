<!--
	@component
	What TIRA offers, as a row of tiles: an icon, a title and a sentence each. Four tiles on wide
	screens, two per row on tablets and one per row on phones.
-->
<script module lang="ts">
	export type SellingPoint = {
		/** An SVG path from `icons.ts`. */
		icon: string;
		title: string;
		text: string;
	};
</script>

<script lang="ts">
	import Icon from '../icons/Icon.svelte';

	let { points }: { points: readonly SellingPoint[] } = $props();
</script>

<ul class="points">
	{#each points as point (point.title)}
		<li class="point">
			<span class="icon" aria-hidden="true"><Icon path={point.icon} /></span>
			<h3>{point.title}</h3>
			<p>{point.text}</p>
		</li>
	{/each}
</ul>

<style>
	/* Four, two or one per row, never three and one left over. */
	.points {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.point {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
		padding: 1.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.5rem;
		background: var(--color-surface-raised);
	}

	.icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 3rem;
		height: 3rem;
		border-radius: 1rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	h3 {
		margin: 0.25rem 0 0;
		color: var(--color-primary-dark);
		font-size: 1.25rem;
		line-height: 1.625rem;
		letter-spacing: -0.0125rem;
	}

	p {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.9375rem;
		line-height: 1.4375rem;
	}

	@media (width < 1100px) {
		.points {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (width < 760px) {
		.points {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.75rem;
		}

		/* Icon beside the text, so four points fit on few screens. */
		.point {
			display: grid;
			grid-template-columns: 3rem 1fr;
			gap: 0.25rem 1rem;
			padding: 1.125rem;
			border-radius: 1.25rem;
		}

		.icon {
			grid-row: span 2;
		}

		h3 {
			margin: 0;
			font-size: 1.125rem;
			line-height: 1.5rem;
		}
	}
</style>
