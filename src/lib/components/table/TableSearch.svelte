<script lang="ts" generics="T">
	import Icon from '../icons/Icon.svelte';
	import { close, search } from '../icons/icons.ts';
	import { createFilter, describeFilter, normalize, parseDraft } from './filtering.ts';
	import type { Column, Filter } from './types.ts';

	type Suggestion = { key: string; label: string; detail: string; run: () => void };

	let {
		columns,
		filters = $bindable([]),
		draftFilter = $bindable(null),
		options = {},
		label,
		placeholder = 'Search or filter by column'
	}: {
		columns: Column<T>[];
		/** The filters the user has confirmed (Enter or a suggestion): the pills. */
		filters?: Filter[];
		/**
		 * The filter for what is being typed, as an "everywhere" search or for the column given with
		 * `column:`. It follows the input `DEBOUNCE_MS` after the last keystroke, and is `null` as soon
		 * as the input is empty, so rows (or later a server) are not queried on every key.
		 */
		draftFilter?: Filter | null;
		/** Values to suggest per enum column id. */
		options?: Record<string, string[]>;
		label: string;
		placeholder?: string;
	} = $props();

	/** How long `draftFilter` waits after the last keystroke. */
	const DEBOUNCE_MS = 250;

	const id = $props.id();
	const listId = `${id}-list`;
	const optionId = (index: number) => `${id}-option-${index}`;

	let input: HTMLInputElement | undefined;
	let draft = $state('');
	let open = $state(false);
	/** The suggestion picked with the arrow keys. `null` means the default one. */
	let cursor: number | null = $state(null);

	const searchable = $derived(columns.filter((column) => column.searchable !== false));
	const parsed = $derived(parseDraft(draft, searchable));

	const typedFilter = $derived(
		parsed ? createFilter(parsed.column, parsed.value) : createFilter(null, draft)
	);

	const suggestions = $derived.by((): Suggestion[] => {
		const text = draft.trim();

		if (parsed) {
			const { column, value } = parsed;
			const list: Suggestion[] = [];
			if (column.type === 'enum') {
				const wanted = normalize(value.trim());
				for (const option of options[column.id] ?? []) {
					if (!normalize(option).includes(wanted)) continue;
					list.push({
						key: `value:${option}`,
						label: option,
						detail: column.label,
						run: () => commit(column, option, true)
					});
				}
			}
			if (value.trim()) {
				list.push({
					key: 'column-text',
					label: value.trim(),
					detail: `in ${column.label}`,
					run: () => commit(column, value)
				});
			}
			return list;
		}

		if (!text) {
			return searchable.map((column) => ({
				key: `complete:${column.id}`,
				label: `${column.label}:`,
				detail: hint(column),
				run: () => complete(column)
			}));
		}

		const list: Suggestion[] = [
			{ key: 'everywhere', label: text, detail: 'everywhere', run: () => commit(null, text) }
		];
		for (const column of searchable) {
			if (normalize(column.label).startsWith(normalize(text))) {
				list.push({
					key: `complete:${column.id}`,
					label: `${column.label}:`,
					detail: 'filter by column',
					run: () => complete(column)
				});
			}
		}
		for (const column of searchable) {
			// A number column only makes sense for numbers, `>10` or `10..50`.
			if (column.type === 'number' && createFilter(column, text)?.operator === 'contains') continue;
			list.push({
				key: `in:${column.id}`,
				label: text,
				detail: `in ${column.label}`,
				run: () => commit(column, text)
			});
		}
		return list;
	});

	/** The suggestion Enter picks by default: none for an empty draft or a bare `column:`. */
	const defaultIndex = $derived(draft.trim() && !(parsed && !parsed.value.trim()) ? 0 : -1);
	const active = $derived(Math.min(cursor ?? defaultIndex, suggestions.length - 1));
	const showList = $derived(open && suggestions.length > 0);

	function hint(column: Column<T>): string {
		if (column.type === 'number') return 'number, e.g. >10 or 10..50';
		if (column.type === 'enum') return 'pick a value';
		return 'text';
	}

	function commit(column: Column<T> | null, raw: string, exact = false) {
		const filter = createFilter(column, raw, { exact });
		if (filter && !filters.some((existing) => existing.id === filter.id)) {
			filters = [...filters, filter];
		}
		draft = '';
		cursor = null;
		open = false;
	}

	function complete(column: Column<T>) {
		draft = `${column.label}:`;
		cursor = null;
		input?.focus();
	}

	function remove(filterId: string) {
		filters = filters.filter((filter) => filter.id !== filterId);
		input?.focus();
	}

	function clearAll() {
		filters = [];
		draft = '';
		cursor = null;
		input?.focus();
	}

	function onkeydown(event: KeyboardEvent) {
		switch (event.key) {
			case 'ArrowDown':
			case 'ArrowUp': {
				if (suggestions.length === 0) return;
				event.preventDefault();
				open = true;
				const last = suggestions.length - 1;
				if (event.key === 'ArrowDown') cursor = active >= last ? 0 : active + 1;
				else cursor = active <= 0 ? last : active - 1;
				break;
			}
			case 'Enter': {
				const suggestion = suggestions[showList ? active : defaultIndex];
				if (suggestion) {
					event.preventDefault();
					suggestion.run();
				}
				break;
			}
			case 'Escape':
				if (open) {
					open = false;
					event.preventDefault();
				} else if (draft) {
					draft = '';
				}
				break;
			case 'Backspace':
				if (draft === '' && filters.length > 0) remove(filters[filters.length - 1].id);
				break;
		}
	}

	/** Keeps the option chosen with the arrow keys in view while the list scrolls. */
	function scrollIntoViewIfActive(index: number) {
		return (option: HTMLElement) => {
			if (index === active) option.scrollIntoView({ block: 'nearest' });
		};
	}

	// An effect for the timer: the draft changes by typing and by the functions above alike.
	$effect(() => {
		const next = typedFilter;
		if (!next) {
			// Nothing typed (or it was just confirmed or cleared): no reason to wait.
			draftFilter = null;
			return;
		}
		const timer = setTimeout(() => {
			if (draftFilter?.id !== next.id) draftFilter = next;
		}, DEBOUNCE_MS);
		return () => clearTimeout(timer);
	});
</script>

<div class={['search', { open: showList }]}>
	<div class="field">
		<label class="icon" for={id}>
			<Icon path={search} size={18} />
			<span class="sr-only">{label}</span>
		</label>

		{#if filters.length > 0}
			<ul class="pills" aria-label="Active filters">
				{#each filters as filter (filter.id)}
					{@const description = describeFilter(filter, columns)}
					<li class={['pill', { everywhere: description.column === null }]}>
						{#if description.column}<span class="pill-column">{description.column}:</span>{/if}
						<span class="pill-text">{description.text}</span>
						<button
							type="button"
							aria-label="Remove filter {description.column
								? `${description.column}: `
								: ''}{description.text}"
							onclick={() => remove(filter.id)}
						>
							<Icon path={close} size={14} />
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		<input
			bind:this={input}
			bind:value={draft}
			{id}
			type="text"
			role="combobox"
			aria-expanded={showList}
			aria-controls={listId}
			aria-autocomplete="list"
			aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
			autocomplete="off"
			spellcheck="false"
			{placeholder}
			onfocus={() => (open = true)}
			onblur={() => (open = false)}
			oninput={() => {
				open = true;
				cursor = null;
			}}
			{onkeydown}
		/>

		{#if filters.length > 0 || draft}
			<button type="button" class="clear" aria-label="Clear all filters" onclick={clearAll}>
				<Icon path={close} size={18} />
			</button>
		{/if}
	</div>

	{#if showList}
		<!-- The popup keeps the focus in the input, so the options are not focusable themselves. -->
		<ul
			id={listId}
			class="popup"
			role="listbox"
			aria-label="Suggestions"
			onmousedown={(e) => e.preventDefault()}
		>
			{#each suggestions as suggestion, index (suggestion.key)}
				<!-- Keys are handled by the combobox input, the options only react to the mouse. -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id={optionId(index)}
					role="option"
					aria-selected={index === active}
					class={{ active: index === active }}
					onclick={suggestion.run}
					{@attach scrollIntoViewIfActive(index)}
				>
					<span class="option-label">{suggestion.label}</span>
					<span class="option-detail">{suggestion.detail}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.search {
		/* Like the other text fields and popups; what sits inside is a step less round. */
		--radius: 0.75rem;
		--radius-inner: 0.5rem;
		position: relative;
		flex: 1 1 24rem;
		min-width: 0;
	}

	.field {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.375rem;
		min-height: 2.25rem;
		padding: 0.125rem 0.25rem 0.125rem 0.75rem;
		border-radius: var(--radius);
		background: var(--color-surface-mid);
		color: var(--color-text-muted);
		transition: background-color 0.15s;
	}

	@media (prefers-reduced-motion: reduce) {
		.field {
			transition: none;
		}
	}

	.field:focus-within {
		background: var(--color-surface-raised);
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
	}

	/*
	 * With the suggestions open, field and list are one popup: one outline around both, and the
	 * field's shadow ends at its bottom edge, where the list continues. The field covers the list.
	 */
	.open .field {
		position: relative;
		z-index: 21;
		border-radius: var(--radius) var(--radius) 0 0;
		outline: none;
		box-shadow:
			0 0 0 1px var(--color-outline-variant),
			0 2px 12px rgb(16 38 74 / 0.16);
		clip-path: inset(-24px -24px 0 -24px);
	}

	.icon {
		display: flex;
		align-items: center;
		flex: none;
	}

	.pills {
		display: contents;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pill {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		height: 1.75rem;
		padding-left: 0.5rem;
		border-radius: var(--radius-inner);
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
		font-size: 0.8125rem;
		white-space: nowrap;
	}

	.pill.everywhere {
		background: var(--color-surface-raised);
		box-shadow: inset 0 0 0 1px var(--color-outline-variant);
		color: var(--color-text);
	}

	.pill-column {
		font-weight: 600;
	}

	.pill button,
	.clear {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.pill button {
		margin-right: 0.125rem;
	}

	.pill button:hover,
	.clear:hover {
		background: rgb(127 127 127 / 0.2);
	}

	.clear {
		margin-left: auto;
	}

	input {
		flex: 1 1 8rem;
		min-width: 6rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--color-text);
		font: inherit;
		font-size: 0.875rem;
	}

	input:focus-visible {
		outline: none;
	}

	input::placeholder {
		color: var(--color-text-muted);
	}

	.popup {
		position: absolute;
		z-index: 20;
		inset-inline: 0;
		top: 100%;
		max-height: 18rem;
		margin: 0;
		padding: 0.25rem;
		overflow-y: auto;
		border-top: 1px solid var(--color-outline-variant);
		border-radius: 0 0 var(--radius) var(--radius);
		background: var(--color-surface-raised);
		box-shadow:
			0 0 0 1px var(--color-outline-variant),
			0 6px 20px rgb(16 38 74 / 0.2);
		clip-path: inset(0 -32px -32px -32px);
		list-style: none;
	}

	.popup li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.375rem 0.625rem;
		border-radius: var(--radius-inner);
		color: var(--color-text);
		font-size: 0.875rem;
		cursor: pointer;
	}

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
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.popup li.active .option-detail {
		color: inherit;
	}

	/* On phones: a larger touch target, and 16px text so iOS does not zoom in on focus. */
	@media (width < 760px) {
		.field {
			min-height: 3rem;
			padding-left: 1rem;
		}

		input {
			font-size: 1rem;
		}
	}
</style>
