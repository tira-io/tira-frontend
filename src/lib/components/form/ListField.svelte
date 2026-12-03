<!--
	@component
	A field for a list of short values, such as team names, formats or measures. Each value is a
	chip with its own remove button, so nobody has to type separators. Typing offers matching
	suggestions; Enter adds what was typed, or the suggestion picked with the arrow keys. A pasted
	list (lines, spaces or commas) becomes one chip per item, and leaving the field keeps what was
	typed. Backspace in the empty input removes the last chip.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { close } from '../icons/icons.ts';
	import {
		addItems,
		canonicalItem,
		matchingSuggestions,
		splitItems,
		type ListSuggestion
	} from './list-items.ts';

	let {
		label,
		values = $bindable([]),
		suggestions = [],
		placeholder = 'Type and press Enter',
		help,
		error,
		monospace = false
	}: {
		label: string;
		values?: string[];
		/** Values to offer while typing; anything else can be added too. */
		suggestions?: readonly ListSuggestion[];
		/** Shown in the empty input, e.g. "Add a measure". */
		placeholder?: string;
		help?: string;
		/** Marks the field invalid and replaces `help`. */
		error?: string;
		/** For format names, measures and IDs. */
		monospace?: boolean;
	} = $props();

	const id = $props.id();
	let input: HTMLInputElement | undefined;
	let query = $state('');
	let focused = $state(false);
	/** Escape closed the suggestions; typing opens them again. */
	let dismissed = $state(false);
	/** The suggestion picked with the arrow keys; -1 means Enter adds what was typed. */
	let activeIndex = $state(-1);
	/** Read out after a change, since the chips change silently otherwise. */
	let announcement = $state('');

	const message = $derived(error || help);
	const matches = $derived(matchingSuggestions(suggestions, values, query));
	const open = $derived(focused && !dismissed && matches.length > 0);

	function optionId(index: number) {
		return `${id}-option-${index}`;
	}

	function add(items: readonly string[]) {
		const next = addItems(
			values,
			items.map((item) => canonicalItem(item, suggestions))
		);
		const added = next.slice(values.length);
		values = next;
		query = '';
		activeIndex = -1;
		announcement =
			added.length === 0
				? 'Already in the list'
				: added.length === 1
					? `${added[0]} added`
					: `${added.length} items added`;
	}

	function remove(item: string) {
		values = values.filter((value) => value !== item);
		announcement = `${item} removed`;
		input?.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		switch (event.key) {
			case 'ArrowDown':
			case 'ArrowUp': {
				if (matches.length === 0) return;
				event.preventDefault();
				if (!open) {
					dismissed = false;
					activeIndex = event.key === 'ArrowDown' ? 0 : matches.length - 1;
				} else if (event.key === 'ArrowDown') {
					activeIndex = activeIndex + 1 >= matches.length ? -1 : activeIndex + 1;
				} else {
					activeIndex = activeIndex <= -1 ? matches.length - 1 : activeIndex - 1;
				}
				return;
			}
			case 'Enter': {
				const picked = open && activeIndex >= 0 ? matches[activeIndex] : undefined;
				if (!picked && !query.trim()) return;
				// Enter adds to the list; it must not also submit or advance a form around the field.
				event.preventDefault();
				add(picked ? [picked.value] : splitItems(query));
				return;
			}
			case ',':
			case ';':
				// Typing a separator out of habit ends the item instead of becoming part of it.
				event.preventDefault();
				if (query.trim()) add(splitItems(query));
				return;
			case 'Escape':
				if (!open) return;
				// Closes the suggestions only, not a dialog around the field.
				event.preventDefault();
				event.stopPropagation();
				dismissed = true;
				activeIndex = -1;
				return;
			case 'Backspace':
				if (query === '' && values.length > 0) {
					event.preventDefault();
					remove(values[values.length - 1]);
				}
				return;
		}
	}

	function onpaste(event: ClipboardEvent) {
		const text = event.clipboardData?.getData('text') ?? '';
		if (!/[\s,;]/.test(text.trim())) return;
		event.preventDefault();
		add(splitItems(`${query} ${text}`));
	}

	/** Leaving the field keeps what was typed, so it is not lost when going on in a form. */
	function onfocusout(event: FocusEvent) {
		const field = event.currentTarget as HTMLElement;
		if (event.relatedTarget instanceof Node && field.contains(event.relatedTarget)) return;
		focused = false;
		dismissed = false;
		activeIndex = -1;
		if (query.trim()) add(splitItems(query));
	}

	function scrollIntoViewIfActive(index: number) {
		return (option: HTMLElement) => {
			if (index === activeIndex) option.scrollIntoView({ block: 'nearest' });
		};
	}
</script>

<div
	class={['field', { invalid: !!error, focused, monospace }]}
	onfocusin={() => (focused = true)}
	{onfocusout}
>
	<!-- The suggestions open right below the box, however many rows of chips it has. -->
	<div class="anchor">
		<!-- A click on the free space of the box goes to the input, as in a plain text field. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class="box"
			onclick={(event) => {
				if (event.target === event.currentTarget) input?.focus();
			}}
		>
			<span class="label" id="{id}-label">{label}</span>
			{#if values.length > 0}
				<ul class="chips" aria-labelledby="{id}-label">
					<!-- Keyed by position: values passed in from saved data may repeat. -->
					{#each values as item, index (index)}
						<li class="chip">
							<span class="chip-text">{item}</span>
							<button
								type="button"
								class="remove"
								aria-label="Remove {item}"
								onclick={() => remove(item)}
							>
								<Icon path={close} size={16} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<input
				bind:this={input}
				bind:value={query}
				role="combobox"
				autocomplete="off"
				spellcheck="false"
				{placeholder}
				aria-labelledby="{id}-label"
				aria-describedby={message ? `${id}-message` : undefined}
				aria-invalid={!!error}
				aria-autocomplete="list"
				aria-expanded={open}
				aria-controls="{id}-list"
				aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
				oninput={() => {
					dismissed = false;
					activeIndex = -1;
				}}
				{onkeydown}
				{onpaste}
			/>
		</div>

		<!-- The focus stays in the input: keys are handled there, the options react to the mouse. -->
		<ul
			id="{id}-list"
			class="popup"
			role="listbox"
			aria-label="Suggestions for {label}"
			hidden={!open}
			onmousedown={(event) => event.preventDefault()}
		>
			{#each matches as suggestion, index (suggestion.value)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id={optionId(index)}
					role="option"
					aria-selected={index === activeIndex}
					class={{ active: index === activeIndex }}
					onclick={() => add([suggestion.value])}
					{@attach scrollIntoViewIfActive(index)}
				>
					<span class="option-label">{suggestion.value}</span>
					{#if suggestion.detail}<span class="option-detail">{suggestion.detail}</span>{/if}
				</li>
			{/each}
		</ul>
	</div>

	{#if message}<p id="{id}-message" class="message">{message}</p>{/if}
	<span class="sr-only" aria-live="polite">{announcement}</span>
</div>

<style>
	.anchor {
		position: relative;
	}

	/* Looks like the outlined `TextField`, with the label always raised above the chips. */
	.box {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
		min-height: 3rem;
		padding: 1.375rem 0.5rem 0.375rem 0.875rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		cursor: text;
	}

	.box:hover {
		border-color: var(--color-text);
	}

	.focused .box {
		border-color: var(--color-primary);
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}

	.label {
		position: absolute;
		inset: 0.25rem 0.875rem auto 0.9375rem;
		overflow: hidden;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1rem;
		text-overflow: ellipsis;
		white-space: nowrap;
		pointer-events: none;
	}

	.focused .label {
		color: var(--color-primary);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* The same pill as an active table filter. */
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.125rem;
		max-width: 100%;
		height: 1.75rem;
		padding-left: 0.625rem;
		border-radius: 0.875rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.8125rem;
		cursor: default;
	}

	.chip-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin-right: 0.125rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.remove:hover {
		background: rgb(127 127 127 / 0.2);
	}

	input {
		flex: 1 1 8rem;
		min-width: 8rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--color-text);
		outline: none;
	}

	input::placeholder {
		color: var(--color-text-muted);
	}

	.monospace .chip-text,
	.monospace input,
	.monospace .option-label {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
	}

	.invalid .box {
		border-color: var(--color-error);
		box-shadow: inset 0 0 0 1px var(--color-error);
	}

	.invalid .label {
		color: var(--color-error);
	}

	.popup {
		position: absolute;
		z-index: 20;
		inset-inline: 0;
		top: calc(100% + 0.25rem);
		max-height: 16rem;
		margin: 0;
		padding: 0.25rem;
		overflow-y: auto;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		box-shadow: 0 6px 20px rgb(16 38 74 / 0.2);
		list-style: none;
	}

	.popup li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.375rem 0.625rem;
		border-radius: 0.5rem;
		color: var(--color-text);
		font-size: 0.875rem;
		cursor: pointer;
	}

	.popup li:hover,
	.popup li.active {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.option-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.option-detail {
		flex: none;
		max-width: 60%;
		overflow: hidden;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.popup li.active .option-detail,
	.popup li:hover .option-detail {
		color: inherit;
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
