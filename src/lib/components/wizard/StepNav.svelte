<!--
	@component
	The steps of a wizard, for the `nav` of a `Modal`: numbered steps on wide screens, a progress bar
	with "Step 2 of 4" on small ones. Steps before the current one can be revisited; later ones
	cannot, because they depend on the current one.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { check } from '../icons/icons.ts';

	let {
		steps,
		current,
		ongo,
		progress
	}: {
		steps: readonly { readonly label: string }[];
		/** Index of the current step. */
		current: number;
		/** Called with the index of an earlier step the user goes back to. */
		ongo: (index: number) => void;
		/** Text of the compact progress on small screens; "Step 2 of 4" by default. */
		progress?: string;
	} = $props();

	const progressText = $derived(progress ?? `Step ${current + 1} of ${steps.length}`);
</script>

<ol class="steps" aria-label="Steps">
	{#each steps as step, index (index)}
		{@const done = index < current}
		<li class={['step', { active: index === current, done }]}>
			<button
				type="button"
				disabled={index > current}
				aria-current={index === current ? 'step' : undefined}
				onclick={() => ongo(index)}
			>
				<span class="dot">
					{#if done}<Icon path={check} size={16} />{:else}{index + 1}{/if}
				</span>
				{step.label}
			</button>
		</li>
	{/each}
</ol>
<div class="progress">
	<span class="count">{progressText}</span>
	<div class="segments" aria-hidden="true">
		{#each steps, index (index)}
			<i class={{ on: index <= current }}></i>
		{/each}
	</div>
</div>

<style>
	.steps {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.step {
		display: flex;
		align-items: center;
	}

	.step:not(:last-child)::after {
		content: '';
		width: 1.75rem;
		height: 2px;
		margin-inline: 0.375rem;
		background: var(--color-outline-variant);
	}

	.step.done:not(:last-child)::after {
		background: var(--color-primary);
	}

	.step button {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.25rem 0.875rem 0.25rem 0.25rem;
		border: 0;
		border-radius: 1.5rem;
		background: transparent;
		color: var(--color-text-muted);
		font-weight: 600;
		text-align: start;
		cursor: pointer;
	}

	.step button:hover:not(:disabled) {
		background: var(--color-primary-tint-subtle);
	}

	.step button:disabled {
		cursor: default;
	}

	.active button {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.dot {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		border: 1.5px solid var(--color-outline);
		border-radius: 50%;
		background: var(--color-surface-mid);
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 700;
	}

	.active .dot,
	.done .dot {
		border-color: var(--color-primary);
		background: var(--color-primary);
		color: var(--color-on-dark);
	}

	/* The compact progress replaces the stepper on small screens. */
	.progress {
		display: none;
	}

	.count {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.segments {
		display: flex;
		gap: 0.375rem;
		padding-block: 0.25rem 0.75rem;
	}

	.segments i {
		flex: 1;
		height: 4px;
		border-radius: 2px;
		background: var(--color-outline-variant);
	}

	.segments i.on {
		background: var(--color-primary);
	}

	@media (width < 1100px) {
		.step:not(:last-child)::after {
			width: 1rem;
		}
	}

	@media (width < 720px) {
		.steps {
			display: none;
		}

		.progress {
			display: block;
			width: 100%;
		}
	}
</style>
