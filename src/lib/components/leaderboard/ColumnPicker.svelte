<!--
	@component
	Shows or hides optional columns, or any other set of items such as the measures of a chart. A
	popover (top layer, closes on Escape and outside clicks).
-->
<script lang="ts">
	import type { SvelteSet } from 'svelte/reactivity';
	import Icon from '../icons/Icon.svelte';
	import { viewColumn } from '../icons/icons.ts';
	import { belowLeftEdge, belowRightEdge } from '../popover/position.ts';

	let {
		columns,
		hidden,
		label = 'Columns',
		legend = 'Show columns',
		icon = viewColumn,
		align = 'end',
		bulk
	}: {
		columns: readonly { id: string; label: string }[];
		/** IDs of the hidden columns; the picker adds and removes them. */
		hidden: SvelteSet<string>;
		/** The text of the button. */
		label?: string;
		/** The heading of the list. */
		legend?: string;
		icon?: string;
		/** Which edge of the button the list lines up with: `end` for buttons on the right. */
		align?: 'start' | 'end';
		/** Labels of buttons that show or hide every item at once; without them, there are none. */
		bulk?: { readonly show: string; readonly hide: string };
	} = $props();

	const allHidden = $derived(columns.every((column) => hidden.has(column.id)));
	const noneHidden = $derived(columns.every((column) => !hidden.has(column.id)));

	function showAll() {
		for (const column of columns) hidden.delete(column.id);
	}

	function hideAll() {
		for (const column of columns) hidden.add(column.id);
	}

	const id = $props.id();
	let button: HTMLButtonElement | undefined;
	let position: { top: number; left?: number; right?: number } = $state({ top: 0, right: 0 });

	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !button) return;
		const panel = event.currentTarget as HTMLElement;
		position = align === 'start' ? belowLeftEdge(button, { panel }) : belowRightEdge(button);
	}

	function toggle(columnId: string) {
		if (hidden.has(columnId)) hidden.delete(columnId);
		else hidden.add(columnId);
	}
</script>

<button bind:this={button} type="button" class="trigger" popovertarget={id}>
	<Icon path={icon} size={20} />
	{label}
</button>

<div
	{id}
	popover="auto"
	class="panel"
	style:top="{position.top}px"
	style:left={position.left === undefined ? undefined : `${position.left}px`}
	style:right={position.right === undefined ? undefined : `${position.right}px`}
	ontoggle={place}
>
	<fieldset>
		<legend>{legend}</legend>
		{#if bulk}
			<div class="bulk">
				<button type="button" disabled={noneHidden} onclick={showAll}>{bulk.show}</button>
				<button type="button" disabled={allHidden} onclick={hideAll}>{bulk.hide}</button>
			</div>
		{/if}
		{#each columns as column (column.id)}
			<label>
				<input
					type="checkbox"
					checked={!hidden.has(column.id)}
					onchange={() => toggle(column.id)}
				/>
				{column.label}
			</label>
		{/each}
	</fieldset>
</div>

<style>
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		height: 2.25rem;
		padding: 0 0.75rem;
		border: 0;
		border-radius: 1.125rem;
		background: transparent;
		color: var(--color-primary);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.trigger:hover {
		background: var(--color-primary-container);
	}

	.panel {
		position: fixed;
		inset: auto;
		max-height: min(24rem, 70vh);
		margin: 0;
		padding: 0.75rem 1rem;
		overflow: auto;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: var(--shadow-popup);
	}

	fieldset {
		display: grid;
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 0.5rem;
		padding: 0;
		font-weight: 600;
	}

	.bulk {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin: 0 -0.5rem 0.25rem;
	}

	.bulk button {
		padding: 0.25rem 0.5rem;
		border: 0;
		border-radius: 0.5rem;
		background: transparent;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.875rem;
		font-weight: 600;
		cursor: pointer;
	}

	.bulk button:hover:not(:disabled) {
		background: var(--color-primary-container);
	}

	.bulk button:disabled {
		color: var(--color-text-muted);
		cursor: default;
	}

	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		white-space: nowrap;
		cursor: pointer;
	}

	input {
		width: 1rem;
		height: 1rem;
		accent-color: var(--color-primary);
	}
</style>
