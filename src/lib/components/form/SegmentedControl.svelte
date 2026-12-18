<!--
	@component
	Switches between a few alternatives that are all visible, e.g. what a chart or a table shows.
	Radio buttons, so the arrow keys move between them.
-->
<script lang="ts" generics="Value extends string">
	import Icon from '../icons/Icon.svelte';

	let {
		label,
		options,
		value = $bindable()
	}: {
		/** Names the group for assistive technology, e.g. "Paper type". */
		label: string;
		options: readonly { value: Value; label: string; icon?: string }[];
		value: Value;
	} = $props();

	const name = $props.id();
</script>

<fieldset>
	<legend class="sr-only">{label}</legend>
	{#each options as option (option.value)}
		<label>
			<input type="radio" {name} value={option.value} bind:group={value} />
			{#if option.icon}<Icon path={option.icon} size={18} />{/if}
			{option.label}
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		display: inline-flex;
		min-width: 0;
		max-width: 100%;
		margin: 0;
		padding: 0;
		border: 1px solid var(--color-outline);
		border-radius: 1.125rem;
		background: var(--color-surface-raised);
		overflow: auto hidden;
		scrollbar-width: none;
	}

	label {
		position: relative;
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.375rem;
		height: 2.25rem;
		padding: 0 0.875rem;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	label + label {
		border-left: 1px solid var(--color-outline);
	}

	label:has(input:checked) {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	label:has(input:focus-visible) {
		outline: 3px solid var(--focus-ring);
		outline-offset: -3px;
	}

	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
</style>
