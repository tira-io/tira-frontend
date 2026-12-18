<!--
	@component
	A small select for toolbars and filters, with its label before it or only for screen readers.
	For forms, use `SelectField`.
-->
<script lang="ts" generics="Value extends string">
	let {
		label,
		options,
		value = $bindable(),
		hideLabel = false
	}: {
		label: string;
		options: readonly { value: Value; label: string }[];
		value: Value;
		hideLabel?: boolean;
	} = $props();
</script>

<label>
	<span class={{ 'sr-only': hideLabel }}>{label}</span>
	<select bind:value>
		{#each options as option (option.value)}
			<option value={option.value}>{option.label}</option>
		{/each}
	</select>
</label>

<style>
	label {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	select {
		flex: 1;
		min-width: 0;
		height: 2.25rem;
		padding: 0 0.5rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.5rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		cursor: pointer;
	}

	/* 16px, so iOS does not zoom in on focus. */
	@media (width < 760px) {
		select {
			font-size: 1rem;
		}
	}
</style>
