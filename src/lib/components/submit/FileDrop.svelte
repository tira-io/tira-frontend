<!--
	@component
	The area to add run files and the list of the chosen ones. This is the visual part only: it
	does not read files yet, `onadd` and `onremove` are where that belongs.
-->
<script lang="ts">
	import Button from '../button/Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { close, file as fileIcon, upload } from '../icons/icons.ts';

	let {
		files,
		onadd,
		onremove
	}: {
		files: { name: string; size: string }[];
		onadd: () => void;
		onremove: (name: string) => void;
	} = $props();
</script>

<div class="drop-area">
	<div class="drop">
		<span class="big"><Icon path={upload} size={22} /></span>
		<strong>Drop your run files here</strong>
		<span class="detail">or choose them from your computer</span>
		<Button label="Choose files" variant="outlined" onclick={onadd} />
	</div>

	{#if files.length > 0}
		<ul class="files" aria-label="Selected files">
			{#each files as file (file.name)}
				<li>
					<Icon path={fileIcon} size={22} />
					<span class="name">{file.name}</span>
					<span class="detail">{file.size}</span>
					<button
						type="button"
						class="remove"
						aria-label="Remove {file.name}"
						onclick={() => onremove(file.name)}
					>
						<Icon path={close} size={22} />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.drop-area {
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
	}

	.drop {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 1rem;
		border: 2px dashed var(--color-outline);
		border-radius: 1rem;
		background: var(--color-surface-low);
		text-align: center;
	}

	.big {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.detail {
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.drop :global(.button) {
		margin-block-start: 0.375rem;
	}

	.files {
		margin: 0;
		padding: 0;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
		list-style: none;
		overflow: hidden;
	}

	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.125rem 0.375rem 0.125rem 0.875rem;
		border-block-end: 1px solid var(--color-surface-mid);
		color: var(--color-text-muted);
	}

	li:last-child {
		border-block-end: 0;
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--color-text);
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.remove {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.25rem;
		height: 2.25rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.remove:hover {
		background: var(--color-primary-tint);
	}
</style>
