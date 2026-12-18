<!--
	@component
	A titled list of checkboxes, e.g. one facet of a filter. The parent owns what is checked.
-->
<script lang="ts" generics="Value extends string">
	let {
		label,
		options,
		checked,
		ontoggle
	}: {
		label: string;
		options: readonly { value: Value; label: string }[];
		checked: (value: Value) => boolean;
		ontoggle: (value: Value) => void;
	} = $props();
</script>

<fieldset>
	<legend>{label}</legend>
	{#each options as option (option.value)}
		<label>
			<input
				type="checkbox"
				checked={checked(option.value)}
				onchange={() => ontoggle(option.value)}
			/>
			{option.label}
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 0.375rem;
		padding: 0;
		font-size: 0.8125rem;
		font-weight: 700;
		line-height: 1.25rem;
	}

	label {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding-block: 0.25rem;
		font-size: 0.875rem;
		cursor: pointer;
	}

	input {
		flex: none;
		width: 1rem;
		height: 1rem;
		margin: 0;
		accent-color: var(--color-primary);
		cursor: pointer;
	}
</style>
