<!--
	@component
	What happens to submitted software, as a vertical flow: software → hidden test data → leaderboard.
	The phone version of the start page shows it right below the introduction.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { inventory, leaderboard, lock } from '../icons/icons.ts';

	const headingId = $props.id();
</script>

<section aria-labelledby={headingId}>
	<h2 id={headingId}>What happens to your submission</h2>
	<ol>
		<li class="node">
			<span class="icon"><Icon path={inventory} /></span>
			<span><b>Your software</b><small>Code or a trained model</small></span>
		</li>
		<li class="link" aria-hidden="true">TIRA runs it</li>
		<li class="node hidden">
			<span class="icon"><Icon path={lock} /></span>
			<span><b>Hidden test data</b><small>Stays on TIRA's servers</small></span>
		</li>
		<li class="link" aria-hidden="true">Scores come back</li>
		<li class="node">
			<span class="icon"><Icon path={leaderboard} /></span>
			<span><b>Leaderboard</b><small>You see scores, not the data</small></span>
			<span class="score">0.82</span>
		</li>
	</ol>
</section>

<style>
	section {
		padding: 1.25rem 1.125rem 1.375rem;
		border-radius: 1.75rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	h2 {
		margin: 0 0 0.875rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
		font-weight: 600;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.node {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		min-height: 4rem;
		padding: 0.75rem 0.875rem;
		border-radius: 1.125rem;
		background: var(--color-surface-raised);
	}

	.icon {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.75rem;
		background: var(--color-surface-mid);
		color: var(--color-primary);
	}

	b {
		display: block;
		color: var(--color-text);
		font-size: 1rem;
		line-height: 1.25rem;
	}

	small {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		line-height: 1.125rem;
	}

	.score {
		margin-left: auto;
		color: var(--color-primary);
		font-size: 1.625rem;
		font-weight: 700;
		letter-spacing: -0.03rem;
		font-variant-numeric: tabular-nums;
	}

	/* The test data is the dark, closed box in the middle. */
	.hidden {
		background: var(--color-primary-dark);
	}

	.hidden b {
		color: var(--color-on-dark);
	}

	.hidden small {
		color: var(--color-on-dark-muted);
	}

	.hidden .icon {
		background: rgb(255 255 255 / 0.12);
		color: var(--color-accent-on-dark);
	}

	.link {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		height: 2.125rem;
		margin-left: 2.0625rem;
		color: var(--color-primary);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.link::before {
		content: '';
		width: 2px;
		height: 100%;
		border-radius: 1px;
		background: var(--color-primary);
		opacity: 0.45;
	}
</style>
