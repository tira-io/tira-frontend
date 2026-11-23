<!--
	@component
	A toggle with a label and a description, for turning an option on or off.
-->
<script lang="ts">
	let {
		checked = $bindable(false),
		label,
		description
	}: {
		checked?: boolean;
		label: string;
		description?: string;
	} = $props();
</script>

<label class="switch">
	<span class="text">
		<strong>{label}</strong>
		{#if description}<span class="description">{description}</span>{/if}
	</span>
	<input type="checkbox" role="switch" bind:checked />
	<span class="track" aria-hidden="true"></span>
</label>

<style>
	.switch {
		position: relative;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		cursor: pointer;
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	strong {
		display: block;
		font-weight: 600;
		line-height: 1.5rem;
	}

	.description {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	/* Covers the whole label, so the native control stays the click and touch target. */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.track {
		position: relative;
		flex: none;
		width: 3rem;
		height: 1.75rem;
		border: 2px solid var(--color-outline);
		border-radius: 0.875rem;
		background: var(--color-surface-mid);
		transition:
			background 0.15s,
			border-color 0.15s;
	}

	.track::after {
		content: '';
		position: absolute;
		inset: 0.3125rem auto auto 0.3125rem;
		width: 0.875rem;
		height: 0.875rem;
		border-radius: 50%;
		background: var(--color-outline);
		transition:
			inset 0.15s,
			width 0.15s,
			height 0.15s,
			background 0.15s;
	}

	input:checked + .track {
		border-color: var(--color-primary);
		background: var(--color-primary);
	}

	input:checked + .track::after {
		inset: 0.1875rem auto auto 1.4375rem;
		width: 1.25rem;
		height: 1.25rem;
		background: var(--color-on-dark);
	}

	input:focus-visible + .track {
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.track,
		.track::after {
			transition: none;
		}
	}
</style>
