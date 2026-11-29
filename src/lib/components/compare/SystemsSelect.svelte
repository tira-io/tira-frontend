<!--
	@component
	"Displayed runs": a field that opens a searchable list of checkboxes, one per system. The panel stays
	open while systems are toggled, so several can be chosen in one go. Selected systems show the color
	they have in the charts.
-->
<script module lang="ts">
	export type SystemOption = {
		id: string;
		label: string;
		detail?: string;
		/** The color of a selected system in the charts. */
		color?: string;
	};
</script>

<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { expandMore } from '../icons/icons.ts';
	import { WINDOW_MARGIN_PX } from '../popover/position.ts';
	import { normalize } from '../table/filtering.ts';

	let {
		options,
		selected,
		onchange,
		label = 'Displayed runs'
	}: {
		/** All systems, in the order they are listed. */
		options: readonly SystemOption[];
		/** The ids of the selected systems, in the order they were added. */
		selected: readonly string[];
		onchange: (ids: string[]) => void;
		label?: string;
	} = $props();

	const MIN_PANEL_WIDTH_PX = 288;
	const PANEL_GAP_PX = 4;

	const id = $props.id();
	let trigger: HTMLButtonElement | undefined;
	let list: HTMLUListElement | undefined;
	let query = $state('');
	let position = $state({ top: 0, left: 0, width: 0 });
	/** The systems selected when the panel opened: listed first, and kept in place while toggling. */
	let pinned: ReadonlySet<string> = $state(new Set());

	const chosen = $derived(new Set(selected));
	const matches = $derived(
		[
			...options.filter((option) => pinned.has(option.id)),
			...options.filter((option) => !pinned.has(option.id))
		].filter((option) =>
			normalize(`${option.label} ${option.detail ?? ''}`).includes(normalize(query.trim()))
		)
	);
	const selectedOptions = $derived(
		selected.flatMap((selectedId) => options.find((option) => option.id === selectedId) ?? [])
	);
	const summary = $derived(
		selectedOptions.length === 0
			? 'None'
			: selectedOptions.length === 1
				? selectedOptions[0].label
				: `${selectedOptions.length} runs`
	);

	/** Opens below the field, at least as wide, and inside the window. */
	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !trigger) return;
		const rect = trigger.getBoundingClientRect();
		const width = Math.max(rect.width, MIN_PANEL_WIDTH_PX);
		const maxLeft = window.innerWidth - width - WINDOW_MARGIN_PX;
		position = {
			top: rect.bottom + PANEL_GAP_PX,
			left: Math.max(WINDOW_MARGIN_PX, Math.min(rect.left, maxLeft)),
			width
		};
		query = '';
		pinned = new Set(selected);
	}

	function toggle(optionId: string) {
		onchange(
			chosen.has(optionId)
				? selected.filter((selectedId) => selectedId !== optionId)
				: [...selected, optionId]
		);
	}

	/** Arrow keys move between the search field and the checkboxes. */
	function navigate(event: KeyboardEvent) {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		const boxes = [...(list?.querySelectorAll<HTMLInputElement>('input') ?? [])];
		if (boxes.length === 0) return;
		event.preventDefault();
		const current = boxes.findIndex((box) => box === document.activeElement);
		const next =
			event.key === 'ArrowDown'
				? Math.min(current + 1, boxes.length - 1)
				: Math.max(current - 1, 0);
		boxes[next].focus();
	}
</script>

<div class="field">
	<span class="field-label" id="{id}-label">{label}</span>
	<button
		bind:this={trigger}
		type="button"
		class="trigger"
		popovertarget="{id}-panel"
		aria-labelledby="{id}-label {id}-value"
		aria-haspopup="dialog"
		disabled={options.length === 0}
	>
		<span class="dots" aria-hidden="true">
			{#each selectedOptions.slice(0, 5) as option (option.id)}
				<span class="dot" style:background={option.color}></span>
			{/each}
		</span>
		<span class="value" id="{id}-value">{summary}</span>
		<Icon path={expandMore} size={20} />
	</button>
</div>

<div
	id="{id}-panel"
	popover="auto"
	role="dialog"
	tabindex="-1"
	aria-label={label}
	class="panel"
	style:top="{position.top}px"
	style:left="{position.left}px"
	style:width="{position.width}px"
	ontoggle={place}
	onkeydown={navigate}
>
	<label class="search">
		<span class="sr-only">Search runs</span>
		<!-- svelte-ignore a11y_autofocus -->
		<input type="search" placeholder="Search runs" bind:value={query} autofocus />
	</label>
	<div class="status">
		<span aria-live="polite">{selected.length} of {options.length} selected</span>
		<button
			type="button"
			class="clear"
			disabled={selected.length === 0}
			onclick={() => onchange([])}
		>
			Clear
		</button>
	</div>
	<ul bind:this={list} aria-label="Runs">
		{#each matches as option (option.id)}
			<li>
				<label class="option">
					<input
						type="checkbox"
						checked={chosen.has(option.id)}
						onchange={() => toggle(option.id)}
					/>
					<span class="text">
						<span class="option-label">{option.label}</span>
						{#if option.detail}<span class="detail">{option.detail}</span>{/if}
					</span>
					{#if option.color && chosen.has(option.id)}
						<span class="dot" style:background={option.color} aria-hidden="true"></span>
					{/if}
				</label>
			</li>
		{:else}
			<li class="none">No runs match.</li>
		{/each}
	</ul>
</div>

<style>
	.field {
		position: relative;
		flex: 0 1 20rem;
		min-width: 12rem;
	}

	.field-label {
		position: absolute;
		top: 0.25rem;
		left: 0.75rem;
		color: var(--color-text-muted);
		font-size: 0.6875rem;
		line-height: 1;
		pointer-events: none;
	}

	.trigger {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		height: 2.75rem;
		padding: 0.875rem 0.375rem 0 0.75rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.5rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		font: inherit;
		font-size: 0.8125rem;
		text-align: start;
		cursor: pointer;
	}

	.trigger:disabled {
		color: var(--color-text-muted);
		cursor: not-allowed;
	}

	.trigger:focus-visible {
		outline: 3px solid var(--focus-ring);
		outline-offset: 2px;
	}

	.trigger :global(svg) {
		flex: none;
		margin-top: -0.875rem;
		color: var(--color-text-muted);
	}

	.dots {
		display: inline-flex;
		flex: none;
	}

	.dots:empty {
		display: none;
	}

	.dots .dot + .dot {
		margin-left: -0.1875rem;
	}

	.dots .dot {
		box-shadow: 0 0 0 2px var(--color-surface-raised);
	}

	.value {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.dot {
		display: inline-block;
		flex: none;
		width: 0.625rem;
		height: 0.625rem;
		border-radius: 50%;
	}

	.panel {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		max-width: calc(100vw - 1rem);
		margin: 0;
		padding: 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: var(--shadow-popup);
	}

	.search input {
		box-sizing: border-box;
		width: 100%;
		height: 2.25rem;
		padding: 0 0.75rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.5rem;
		font: inherit;
	}

	.status {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0.375rem 0 0;
		padding: 0 0.25rem 0 0.5rem;
		color: var(--color-text-muted);
		font-size: 0.75rem;
	}

	.clear {
		padding: 0.25rem 0.5rem;
		border: 0;
		border-radius: 1rem;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.clear:hover:not(:disabled) {
		background: var(--color-primary-container);
	}

	.clear:disabled {
		color: var(--color-text-muted);
		cursor: default;
	}

	ul {
		max-height: 18rem;
		margin: 0.25rem 0 0;
		padding: 0;
		overflow: auto;
		list-style: none;
	}

	.option {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.375rem 0.5rem;
		border-radius: 0.375rem;
		cursor: pointer;
	}

	.option:hover,
	.option:has(input:focus-visible) {
		background: var(--color-primary-container);
	}

	.option input {
		flex: none;
		width: 1rem;
		height: 1rem;
		margin: 0;
		accent-color: var(--color-primary);
		cursor: pointer;
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.option-label {
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.detail,
	.none {
		color: var(--color-text-muted);
		font-size: 0.75rem;
	}

	.none {
		padding: 0.375rem 0.5rem;
	}

	@media (width < 760px) {
		.field {
			flex-basis: 100%;
		}
	}
</style>
