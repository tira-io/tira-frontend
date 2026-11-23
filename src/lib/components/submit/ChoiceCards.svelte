<!--
	@component
	Large cards of which exactly one is chosen, each with an icon, a title and a description.
-->
<script lang="ts" generics="T extends string">
	import Icon from '../icons/Icon.svelte';

	let {
		label,
		options,
		value,
		onselect
	}: {
		/** Names the group for assistive technology. */
		label: string;
		options: { value: T; title: string; description: string; icon: string; badge?: string }[];
		value?: T;
		onselect: (value: T) => void;
	} = $props();
</script>

<div class="choices" role="radiogroup" aria-label={label}>
	{#each options as option (option.value)}
		{@const selected = option.value === value}
		<button
			type="button"
			role="radio"
			class="choice"
			class:selected
			aria-checked={selected}
			onclick={() => onselect(option.value)}
		>
			<span class="icon"><Icon path={option.icon} size={26} /></span>
			<span class="text">
				{#if option.badge}<span class="badge">{option.badge}</span>{/if}
				<strong>{option.title}</strong>
				<span class="description">{option.description}</span>
			</span>
			<span class="radio" aria-hidden="true"></span>
		</button>
	{/each}
</div>

<style>
	.choices {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.625rem;
	}

	.choice {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		min-height: 6.5rem;
		padding: 0.875rem;
		border: 1.5px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		text-align: start;
		cursor: pointer;
	}

	.choice:hover {
		border-color: var(--color-outline);
		background: var(--color-surface);
	}

	.selected,
	.selected:hover {
		border-color: var(--color-primary);
		background: var(--color-primary-container);
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}

	.icon {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.75rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.selected .icon {
		background: var(--color-primary);
		color: var(--color-on-dark);
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.125rem;
		min-width: 0;
		padding-inline-end: 1.5rem;
	}

	strong {
		font-size: 1rem;
		line-height: 1.375rem;
	}

	.description {
		color: var(--color-text-muted);
		font-size: 0.84rem;
		line-height: 1.25rem;
	}

	.selected .description {
		color: var(--color-on-primary-container);
	}

	.badge {
		align-self: flex-start;
		margin-block-end: 0.25rem;
		padding: 0 0.625rem;
		border-radius: 0.5rem;
		background: var(--color-success-container);
		color: var(--color-success);
		font-size: 0.78rem;
		font-weight: 600;
		line-height: 1.5rem;
	}

	.radio {
		position: absolute;
		inset: 0.875rem 0.875rem auto auto;
		width: 1.25rem;
		height: 1.25rem;
		border: 2px solid var(--color-outline);
		border-radius: 50%;
		background: var(--color-surface-raised);
	}

	.selected .radio {
		border-color: var(--color-primary);
		background: radial-gradient(
			circle,
			var(--color-primary) 0 5px,
			var(--color-surface-raised) 6px
		);
	}

	@media (width < 720px) {
		.choices {
			grid-template-columns: minmax(0, 1fr);
		}

		.choice {
			min-height: 0;
			padding: 0.75rem;
		}
	}
</style>
