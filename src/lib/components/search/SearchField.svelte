<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { search, close } from '../icons/icons.ts';

	let {
		value = $bindable(''),
		label,
		placeholder = '',
		name = 'q',
		clearable = false,
		onclear
	}: {
		value?: string;
		label: string;
		placeholder?: string;
		name?: string;
		clearable?: boolean;
		onclear?: () => void;
	} = $props();

	const id = $props.id();
	let input: HTMLInputElement | undefined;

	function clear() {
		value = '';
		onclear?.();
		input?.focus();
	}
</script>

<div class="field">
	<label class="control" for={id}>
		<Icon path={search} size={22} />
		<span class="sr-only">{label}</span>
	</label>

	<input bind:this={input} {id} type="search" {name} {placeholder} bind:value />

	{#if clearable && value}
		<button type="button" class="clear" aria-label="Clear search" onclick={clear}>
			<Icon path={close} size={20} />
		</button>
	{/if}
</div>

<style>
	/* A field on the dark background of the header. */
	.field {
		--focus-ring: var(--color-accent-on-dark);
		display: flex;
		align-items: center;
		gap: 0.625rem;
		height: 2.75rem;
		padding-inline: 1rem;
		border-radius: 1.375rem;
		background: rgb(255 255 255 / 0.1);
		color: var(--color-on-dark-muted);
		transition: background-color 0.15s;
	}

	@media (prefers-reduced-motion: reduce) {
		.field {
			transition: none;
		}
	}

	.field:hover {
		background: rgb(255 255 255 / 0.16);
	}

	.field:focus-within {
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
		background: var(--color-surface-raised);
		color: var(--color-text-muted);
	}

	.control {
		display: flex;
		align-items: center;
		flex: none;
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
	}

	input:focus-visible {
		outline: none;
	}

	input::placeholder {
		color: inherit;
		opacity: 0.85;
	}

	input::-webkit-search-cancel-button {
		appearance: none;
	}

	.clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2.5rem;
		height: 2.5rem;
		margin-right: -0.5rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.clear:hover {
		background: rgb(127 127 127 / 0.15);
	}
</style>
