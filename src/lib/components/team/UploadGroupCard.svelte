<!--
	@component
	What an upload group is: its description, paper and how its files are named, with Edit and Delete.
	The list of groups may only know ID and name, so the card loads the details itself, and Edit waits
	for them: the form saves every field, and starting from an incomplete one would erase the rest.
	Mount it anew for another group (`{#key group.id}`).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { DataSourceError } from '#lib/data/errors.ts';
	import type { SubmissionDetails, UploadGroupDetails } from '#lib/data/model.ts';
	import { Resource } from '../admin/resource.svelte.ts';
	import Button from '../button/Button.svelte';
	import { deleteIcon, edit, refresh } from '../icons/icons.ts';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import EditDetailsDialog from './EditDetailsDialog.svelte';

	let {
		group,
		load,
		onsave,
		ondelete
	}: {
		/** The group as the list knows it. */
		group: UploadGroupDetails;
		/** Loads the group with all its details; `undefined` if it does not exist any more. */
		load: () => Promise<UploadGroupDetails | undefined>;
		/** Saves the details; a rejection is shown in the dialog. */
		onsave: (details: SubmissionDetails) => Promise<void>;
		ondelete: () => void;
	} = $props();

	const details = new Resource(async () => {
		const loaded = await load();
		if (!loaded) {
			throw new DataSourceError('not-found', `The upload group ${group.id} does not exist`);
		}
		return loaded;
	});
	onMount(() => void details.load());

	let editing = $state(false);

	async function save(changed: SubmissionDetails) {
		await onsave(changed);
		editing = false;
		details.update((current) => ({
			...current,
			name: changed.name,
			description: changed.description || undefined,
			paperUrl: changed.paperUrl || undefined
		}));
	}

	const nameId = $props.id();
</script>

<article class="group" aria-labelledby={nameId}>
	<header>
		<h3 id={nameId}>{group.name || group.id}</h3>
		<div class="actions">
			<Button
				label="Edit"
				icon={edit}
				variant="outlined"
				disabled={!details.value}
				onclick={() => (editing = true)}
			/>
			<Button label="Delete" icon={deleteIcon} variant="outlined" onclick={ondelete} />
		</div>
	</header>
	{#if details.status.kind === 'failed'}
		<div class="failure" role="alert">
			<p>The details of this group could not be loaded. {details.status.message}</p>
			<Button
				label="Try again"
				icon={refresh}
				variant="outlined"
				onclick={() => void details.load()}
			/>
		</div>
	{:else if !details.value}
		<div aria-busy="true">
			<span class="sr-only">Loading the details…</span>
			<Skeleton width="60%" block />
		</div>
	{:else}
		{@const { description, paperUrl, renameTo } = details.value}
		{#if description}<p class="description">{description}</p>{/if}
		<dl>
			{#if paperUrl}
				<div>
					<dt>Paper</dt>
					<dd>
						<a href={paperUrl} rel="external noopener noreferrer" target="_blank">{paperUrl}</a>
					</dd>
				</div>
			{/if}
			<div>
				<dt>Uploaded files</dt>
				<dd>
					{#if renameTo}Renamed to <code>{renameTo}</code>{:else}Named as the organizers ask{/if}
				</dd>
			</div>
			{#if group.imported}
				<div>
					<dt>Origin</dt>
					<dd>Imported from another task</dd>
				</div>
			{/if}
		</dl>
	{/if}
</article>

{#if editing && details.value}
	<EditDetailsDialog
		title="Edit {group.name || group.id}"
		details={{
			name: details.value.name,
			description: details.value.description ?? '',
			paperUrl: details.value.paperUrl ?? ''
		}}
		onclose={() => (editing = false)}
		onsave={save}
	/>
{/if}

<style>
	.group {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 1.25rem 1.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	h3 {
		margin: 0;
		font-size: 1.125rem;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.description {
		margin: 0;
		line-height: 1.5rem;
		white-space: pre-line;
	}

	dl {
		display: grid;
		gap: 0.5rem;
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 11rem minmax(0, 1fr);
		gap: 1rem;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border-radius: 1rem;
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.failure p {
		flex: 1;
		margin: 0;
	}

	@media (width < 600px) {
		dl div {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
	}
</style>
