<!--
	@component
	A multi-line text field, styled like `TextField`: the label sits above the text, with optional
	help text and an error state. It grows with its content (where browsers support it) up to
	20rem, then scrolls.
-->
<script lang="ts">
	let {
		label,
		value = $bindable(''),
		help,
		error,
		rows = 3,
		monospace = false
	}: {
		label: string;
		value?: string;
		help?: string;
		/** Marks the field invalid and replaces `help`. */
		error?: string;
		/** Height when empty, in lines. */
		rows?: number;
		/** For code, commands and JSON. */
		monospace?: boolean;
	} = $props();

	const id = $props.id();
	const message = $derived(error || help);
</script>

<div class={['field', { invalid: !!error }]}>
	<div class="box">
		<textarea
			{id}
			{rows}
			class={{ monospace }}
			spellcheck={!monospace}
			bind:value
			aria-invalid={!!error}
			aria-describedby={message ? `${id}-message` : undefined}></textarea>
		<label for={id}>{label}</label>
	</div>
	{#if message}<p id="{id}-message" class="message">{message}</p>{/if}
</div>

<style>
	.box {
		position: relative;
	}

	textarea {
		display: block;
		width: 100%;
		min-height: 3rem;
		max-height: 20rem;
		padding: 1.375rem 0.875rem 0.5rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		font: inherit;
		line-height: 1.5;
		resize: vertical;
		outline: none;
		field-sizing: content;
	}

	textarea:hover {
		border-color: var(--color-text);
	}

	textarea:focus {
		border-color: var(--color-primary);
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}

	.monospace {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 0.875rem;
	}

	/* The label stays small above the text, so a long text never covers it. */
	label {
		position: absolute;
		inset: 1px 0.875rem auto 1px;
		padding: 0.25rem 0 0.125rem 0.875rem;
		border-radius: 0.75rem 0 0 0;
		background: var(--color-surface-raised);
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1rem;
		pointer-events: none;
	}

	textarea:focus + label {
		color: var(--color-primary);
	}

	.invalid textarea {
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
</style>
