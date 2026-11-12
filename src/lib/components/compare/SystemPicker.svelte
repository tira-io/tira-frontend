<!--
	@component
	"Add system": a popover listing the systems that can be added, with a search field.
-->
<script lang="ts">
	import { normalize } from '../table/filtering';
	import Icon from '../icons/Icon.svelte';
	import { add } from '../icons/icons';

	let {
		options,
		onpick,
		disabledReason
	}: {
		options: readonly { id: string; label: string; detail?: string }[];
		onpick: (id: string) => void;
		/** Disables the picker and says why, e.g. "Compare up to 3 systems". */
		disabledReason?: string;
	} = $props();

	const id = $props.id();
	let button: HTMLButtonElement | undefined = $state();
	let panel: HTMLDivElement | undefined = $state();
	let query = $state('');
	let position = $state({ top: 0, left: 0 });

	const matches = $derived(
		options.filter((option) =>
			normalize(`${option.label} ${option.detail ?? ''}`).includes(normalize(query.trim()))
		)
	);

	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !button) return;
		const rect = button.getBoundingClientRect();
		position = { top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 300) };
		query = '';
	}

	function pick(optionId: string) {
		onpick(optionId);
		panel?.hidePopover();
		button?.focus();
	}
</script>

<button
	bind:this={button}
	type="button"
	class="trigger"
	popovertarget={id}
	disabled={Boolean(disabledReason) || options.length === 0}
	title={disabledReason}
>
	<Icon path={add} size={18} />
	Add system
</button>
{#if disabledReason}<span class="sr-only">{disabledReason}</span>{/if}

<div
	bind:this={panel}
	{id}
	popover="auto"
	class="panel"
	style:top="{position.top}px"
	style:left="{position.left}px"
	ontoggle={place}
>
	<label class="search">
		<span class="sr-only">Search systems</span>
		<!-- svelte-ignore a11y_autofocus -->
		<input type="search" placeholder="Search systems" bind:value={query} autofocus />
	</label>
	<ul aria-label="Systems">
		{#each matches as option (option.id)}
			<li>
				<button type="button" onclick={() => pick(option.id)}>
					<span class="label">{option.label}</span>
					{#if option.detail}<span class="detail">{option.detail}</span>{/if}
				</button>
			</li>
		{:else}
			<li class="none">No systems match.</li>
		{/each}
	</ul>
</div>

<style>
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		height: 2.25rem;
		padding: 0 0.875rem 0 0.625rem;
		border: 1px dashed var(--color-outline);
		border-radius: 0.5rem;
		background: transparent;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.trigger:hover:not(:disabled) {
		background: var(--color-primary-container);
	}

	.trigger:disabled {
		color: var(--color-text-muted);
		cursor: not-allowed;
	}

	.panel {
		position: fixed;
		inset: auto;
		width: min(18rem, calc(100vw - 1rem));
		margin: 0;
		padding: 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.75rem;
		background: var(--color-surface-raised);
		color: var(--color-text);
		box-shadow: 0 4px 16px rgb(16 38 74 / 0.18);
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

	ul {
		max-height: 16rem;
		margin: 0.5rem 0 0;
		padding: 0;
		overflow: auto;
		list-style: none;
	}

	li button {
		display: flex;
		flex-direction: column;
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

	li button:hover,
	li button:focus-visible {
		background: var(--color-primary-container);
	}

	.label {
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
</style>
