<!--
	@component
	A menu to save a chart: the figure as SVG, PDF or PNG at the width of one or two columns of a
	paper, or its data as CSV. `onexport` does the saving; the menu shows its progress and errors.
-->
<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import { download, expandMore } from '../icons/icons.ts';
	import { PNG_DPI, type ExportFormat } from './export.ts';
	import { PRINT_SIZES, type PrintSize } from './figure.ts';

	let {
		onexport,
		printSize = $bindable('single')
	}: {
		onexport: (format: ExportFormat, size: PrintSize) => Promise<void>;
		printSize?: PrintSize;
	} = $props();

	const id = $props.id();
	const FORMATS: { format: ExportFormat; label: string; detail: string }[] = [
		{ format: 'pdf', label: 'PDF', detail: 'Vector, for LaTeX and Word' },
		{ format: 'svg', label: 'SVG', detail: 'Vector, editable in Inkscape or Illustrator' },
		{ format: 'png', label: 'PNG', detail: `Image at ${PNG_DPI} dpi` },
		{ format: 'csv', label: 'CSV', detail: 'The data of the chart' }
	];

	let button: HTMLButtonElement | undefined = $state();
	let panel: HTMLDivElement | undefined = $state();
	let position = $state({ top: 0, right: 0 });
	let busy: ExportFormat | undefined = $state();
	let error = $state('');

	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !button) return;
		const rect = button.getBoundingClientRect();
		position = { top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) };
		error = '';
	}

	async function save(format: ExportFormat) {
		busy = format;
		error = '';
		try {
			await onexport(format, printSize);
			panel?.hidePopover();
			button?.focus();
		} catch (reason) {
			console.error(reason);
			error = `The ${format.toUpperCase()} could not be created.`;
		} finally {
			busy = undefined;
		}
	}
</script>

<button bind:this={button} type="button" class="trigger" popovertarget={id}>
	<Icon path={download} size={18} />
	Download
	<Icon path={expandMore} size={18} />
</button>

<div
	bind:this={panel}
	{id}
	popover="auto"
	class="panel"
	style:top="{position.top}px"
	style:right="{position.right}px"
	ontoggle={place}
>
	<fieldset>
		<legend>Figure width</legend>
		{#each Object.entries(PRINT_SIZES) as [key, option] (key)}
			<label>
				<input type="radio" name="{id}-size" value={key} bind:group={printSize} />
				<span>{option.label}</span>
				<span class="detail">{option.detail}</span>
			</label>
		{/each}
	</fieldset>
	<ul aria-label="Formats">
		{#each FORMATS as option (option.format)}
			<li>
				<button type="button" disabled={busy !== undefined} onclick={() => save(option.format)}>
					<span class="format">{option.label}</span>
					<span class="detail">{busy === option.format ? 'Preparing…' : option.detail}</span>
				</button>
			</li>
		{/each}
	</ul>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</div>

<style>
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.375rem 0.375rem 0.375rem 0.625rem;
		border: 0;
		border-radius: 1rem;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.trigger:hover {
		background: var(--color-primary-container);
	}

	.panel {
		position: fixed;
		inset: auto;
		width: min(19rem, calc(100vw - 1rem));
		margin: 0;
		padding: 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: 0 4px 16px rgb(16 38 74 / 0.18);
		font-size: 0.8125rem;
	}

	fieldset {
		margin: 0 0 0.5rem;
		padding: 0 0 0.5rem;
		border: 0;
		border-bottom: 1px solid var(--color-outline-variant);
	}

	legend {
		padding: 0.25rem 0.5rem;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
	}

	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0.5rem;
		border-radius: 0.375rem;
		cursor: pointer;
	}

	label:hover {
		background: var(--color-surface-low);
	}

	label .detail {
		margin-left: auto;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li button {
		display: flex;
		align-items: baseline;
		gap: 0.75rem;
		width: 100%;
		padding: 0.375rem 0.5rem;
		border: 0;
		border-radius: 0.375rem;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	li button:hover:not(:disabled),
	li button:focus-visible {
		background: var(--color-primary-container);
	}

	li button:disabled {
		cursor: progress;
	}

	.format {
		width: 2.25rem;
		font-weight: 700;
	}

	.detail {
		color: var(--color-text-muted);
		font-size: 0.75rem;
	}

	.error {
		margin: 0.5rem 0.5rem 0.25rem;
		color: var(--color-error);
	}
</style>
