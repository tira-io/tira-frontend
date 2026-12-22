<!--
	@component
	A text field with a floating label, optional help text and an error state. The help text is
	replaced by `error` when there is one, and linked to the input for assistive technology.
-->
<script lang="ts">
	let {
		label,
		value = $bindable(''),
		help,
		error,
		type = 'text',
		readonly = false,
		monospace = false
	}: {
		label: string;
		value?: string;
		help?: string;
		/** Marks the field invalid and replaces `help`. */
		error?: string;
		/** Brings up the fitting keyboard on phones; the value stays a text and is not checked. */
		type?: 'text' | 'url' | 'email' | 'number';
		/** Shows the value without letting it change, e.g. an ID fixed after creation. */
		readonly?: boolean;
		/** For code, commands and IDs. */
		monospace?: boolean;
	} = $props();

	const id = $props.id();
	const message = $derived(error || help);
</script>

<div class={['field', { invalid: !!error }]}>
	<div class="box">
		<input
			{id}
			type={type === 'number' ? 'text' : type}
			inputmode={type === 'number' ? 'decimal' : undefined}
			{readonly}
			class={{ monospace }}
			placeholder=" "
			autocomplete="off"
			bind:value
			aria-invalid={!!error}
			aria-describedby={message ? `${id}-message` : undefined}
		/>
		<label for={id}>{label}</label>
	</div>
	{#if message}<p id="{id}-message" class="message">{message}</p>{/if}
</div>

<style>
	.box {
		position: relative;
	}

	input {
		display: block;
		width: 100%;
		min-height: 3rem;
		padding: 1.25rem 0.875rem 0.25rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		text-overflow: ellipsis;
		outline: none;
	}

	input:hover {
		border-color: var(--color-text);
	}

	input:read-only {
		border-style: dashed;
		background: var(--color-surface-low);
		color: var(--color-text-muted);
	}

	input:focus {
		border-color: var(--color-primary);
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}

	.monospace {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 0.875rem;
	}

	label {
		position: absolute;
		inset: 0.75rem 0.875rem auto 0.9375rem;
		overflow: hidden;
		color: var(--color-text-muted);
		line-height: 1.5rem;
		text-overflow: ellipsis;
		white-space: nowrap;
		pointer-events: none;
		transition:
			inset-block-start 0.12s,
			font-size 0.12s,
			line-height 0.12s;
	}

	input:focus + label,
	input:not(:placeholder-shown) + label {
		inset-block-start: 0.25rem;
		font-size: 0.75rem;
		line-height: 1rem;
	}

	input:focus + label {
		color: var(--color-primary);
	}

	.invalid input {
		border-color: var(--color-error);
		box-shadow: inset 0 0 0 1px var(--color-error);
	}

	.invalid label {
		color: var(--color-error);
	}

	.message {
		margin: 0.25rem 0.875rem 0;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		line-height: 1.2rem;
	}

	.invalid .message {
		color: var(--color-error);
	}

	@media (prefers-reduced-motion: reduce) {
		label {
			transition: none;
		}
	}
</style>
