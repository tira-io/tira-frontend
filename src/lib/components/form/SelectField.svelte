<!--
	@component
	A select with a label above the chosen value, optional help text and an error state. The help
	text is replaced by `error` when there is one.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { expandMore } from '../icons/icons.ts';

	let {
		label,
		options,
		value = $bindable(''),
		placeholder,
		help,
		error
	}: {
		label: string;
		options: { value: string; label: string }[];
		value?: string;
		/** Label of the empty choice, e.g. "Select a dataset". Without it, there is no empty choice. */
		placeholder?: string;
		help?: string;
		/** Marks the field invalid and replaces `help`. */
		error?: string;
	} = $props();

	const id = $props.id();
	const message = $derived(error || help);
</script>

<div class={{ invalid: !!error }}>
	<div class="box">
		<select
			{id}
			bind:value
			aria-invalid={!!error}
			aria-describedby={message ? `${id}-message` : undefined}
		>
			{#if placeholder}<option value="">{placeholder}</option>{/if}
			{#each options as option (option.value)}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
		<label for={id}>{label}</label>
		<span class="caret"><Icon path={expandMore} /></span>
	</div>
	{#if message}<p id="{id}-message" class="message">{message}</p>{/if}
</div>

<style>
	.box {
		position: relative;
	}

	select {
		display: block;
		width: 100%;
		min-height: 3rem;
		padding: 1.25rem 2.5rem 0.25rem 0.875rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		text-overflow: ellipsis;
		outline: none;
		appearance: none;
		cursor: pointer;
	}

	select:hover {
		border-color: var(--color-text);
	}

	select:focus {
		border-color: var(--color-primary);
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}

	label {
		position: absolute;
		inset: 0.25rem 2.5rem auto 0.9375rem;
		overflow: hidden;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1rem;
		text-overflow: ellipsis;
		white-space: nowrap;
		pointer-events: none;
	}

	select:focus + label {
		color: var(--color-primary);
	}

	.caret {
		position: absolute;
		inset: 0.75rem 0.625rem auto auto;
		color: var(--color-text-muted);
		pointer-events: none;
	}

	.message {
		margin: 0.25rem 0.875rem 0;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		line-height: 1.2rem;
	}

	.invalid select {
		border-color: var(--color-error);
		box-shadow: inset 0 0 0 1px var(--color-error);
	}

	.invalid label,
	.invalid .message {
		color: var(--color-error);
	}
</style>
