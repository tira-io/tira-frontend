<!--
	The datasets of the task, with everything an organizer does to one on its row: edit it, download
	its inputs or truth, delete it. New datasets are added with the command line client; the table's
	action explains how.
-->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import DatasetDownloadDialog from '#lib/components/admin/DatasetDownloadDialog.svelte';
	import DatasetForm from '#lib/components/admin/DatasetForm.svelte';
	import NewDatasetDialog from '#lib/components/admin/NewDatasetDialog.svelte';
	import { describeFailure } from '#lib/components/admin/failure.ts';
	import Button from '#lib/components/button/Button.svelte';
	import IconButton from '#lib/components/button/IconButton.svelte';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { add, deleteIcon, download, edit } from '#lib/components/icons/icons.ts';
	import Modal from '#lib/components/modal/Modal.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import Table from '#lib/components/table/Table.svelte';
	import type { Column } from '#lib/components/table/types.ts';
	import type { DatasetSettings, ManagedDataset } from '#lib/data/model.ts';

	const admin = getAdminState();
	onMount(() => {
		void admin.datasets.ensure();
	});

	const columns: Column<ManagedDataset>[] = [
		{
			id: 'name',
			label: 'Dataset',
			value: (row) => row.name,
			searchText: (row) => `${row.name} ${row.id}`,
			card: 'title'
		},
		{
			id: 'split',
			label: 'Split',
			type: 'enum',
			value: (row) => (row.split === 'training' ? 'Training' : 'Test')
		},
		{
			id: 'inputs',
			label: 'Inputs',
			type: 'enum',
			value: (row) => (row.confidential ? 'Confidential' : 'Public')
		},
		{
			id: 'leaderboard',
			label: 'Evaluations',
			type: 'enum',
			value: (row) =>
				row.leaderboardPublic === undefined ? '' : row.leaderboardPublic ? 'Public' : 'Private'
		}
	];

	/** The dataset whose form is open, with its loaded settings. */
	let editing: DatasetSettings | undefined = $state();
	let showNewDataset = $state(false);
	/** The non-public dataset whose download command is shown. */
	let downloading: ManagedDataset | undefined = $state();

	// Like the backend: only public training data downloads without signing in, and a link can not send the key.
	const isPublic = (row: ManagedDataset) => !row.confidential && row.id.endsWith('-training');
	/** The ID of the dataset whose settings are loading for the form. */
	let openingId: string | undefined = $state();
	let deleting: ManagedDataset | undefined = $state();
	let deleteBusy = $state(false);
	let deleteFailure: string | undefined = $state();

	const datasets = $derived(admin.datasets.value);

	async function openEdit(dataset: ManagedDataset) {
		openingId = dataset.id;
		try {
			editing = await admin.act((service) => service.getDatasetSettings(dataset.id));
		} catch (reason) {
			notify.error({
				title: `${dataset.name} could not be opened`,
				description: describeFailure(reason)
			});
		} finally {
			openingId = undefined;
		}
	}

	async function save(settings: DatasetSettings) {
		await admin.act((service) => service.updateDataset(settings));
		editing = undefined;
		notify.success({
			title: 'Dataset saved',
			description: `${settings.name} has the new settings.`
		});
		await refresh();
	}

	async function confirmDelete() {
		if (!deleting) return;
		const dataset = deleting;
		deleteBusy = true;
		deleteFailure = undefined;
		try {
			await admin.act((service) => service.deleteDataset(dataset.id));
		} catch (reason) {
			deleteFailure = describeFailure(reason);
			return;
		} finally {
			deleteBusy = false;
		}
		deleting = undefined;
		admin.datasets.update((rows) => rows.filter((row) => row.id !== dataset.id));
		notify.success({
			title: 'Dataset deleted',
			description: `${dataset.name} is no longer part of the task.`
		});
		await refresh();
	}

	/** The list here, and the public pages of the task, which list the datasets too. */
	async function refresh() {
		await Promise.all([admin.datasets.load(), invalidateAll()]);
	}
</script>

{#snippet downloadLink(href: string, label: string, description: string)}
	<a class="download" {href} rel="external" aria-label={description} download>
		<Icon path={download} size={18} />{label}
	</a>
{/snippet}

<AdminSection
	title="Datasets"
	description="Inputs and truth that participants' software runs on and is evaluated with."
	resource={admin.datasets}
>
	<Table
		label="Datasets"
		{columns}
		rows={datasets ?? []}
		rowKey={(row) => row.id}
		loading={!datasets}
		placeholderRows={4}
		searchPlaceholder="Search datasets"
		urlParam={null}
		action={{ label: 'New dataset', icon: add, onclick: () => (showNewDataset = true) }}
		emptyText="This task has no datasets yet. Add one with the command line client, see New dataset."
	>
		<!-- The ID, which participants use with the TIRA client, under the name: names often repeat it. -->
		{#snippet cell({ row, column, text })}
			{#if column.id === 'name'}
				<span class="name">{text}</span>
				{#if row.id !== row.name}<code class="id">{row.id}</code>{/if}
			{:else}
				{text}
			{/if}
		{/snippet}
		{#snippet rowActions({ row })}
			{@const inputs = admin.downloadUrl(row, 'inputs')}
			{@const truths = admin.downloadUrl(row, 'truths')}
			<IconButton
				label="Edit {row.name}"
				icon={edit}
				disabled={openingId === row.id}
				onclick={() => openEdit(row)}
			/>
			{#if inputs && truths}
				{#if isPublic(row)}
					<!-- Two downloads with one icon would look alike, so these say what they download. -->
					{@render downloadLink(inputs, 'Inputs', `Download the inputs of ${row.name}`)}
					{@render downloadLink(truths, 'Truth', `Download the truth of ${row.name}`)}
				{:else}
					<IconButton
						label="Download {row.name}"
						icon={download}
						onclick={() => (downloading = row)}
					/>
				{/if}
			{/if}
			<IconButton
				label="Delete {row.name}"
				icon={deleteIcon}
				tone="danger"
				onclick={() => {
					deleteFailure = undefined;
					deleting = row;
				}}
			/>
		{/snippet}
	</Table>
</AdminSection>

{#if editing}
	<DatasetForm
		taskId={admin.taskId}
		dataset={editing}
		onclose={() => (editing = undefined)}
		onsubmit={save}
	/>
{/if}

{#if downloading}
	<DatasetDownloadDialog datasetId={downloading.id} onclose={() => (downloading = undefined)} />
{/if}

{#if showNewDataset}
	<NewDatasetDialog taskId={admin.taskId} onclose={() => (showNewDataset = false)} />
{/if}

{#if deleting}
	{@const dataset = deleting}
	{#snippet footer()}
		<Button
			label="Cancel"
			variant="text"
			disabled={deleteBusy}
			onclick={() => (deleting = undefined)}
		/>
		<span class="spacer"></span>
		<Button
			label="Delete dataset"
			icon={deleteIcon}
			variant="danger"
			disabled={deleteBusy}
			onclick={confirmDelete}
		/>
	{/snippet}
	<Modal title="Delete dataset" size="compact" onclose={() => (deleting = undefined)} {footer}>
		<p class="confirm">
			Delete <strong>{dataset.name}</strong>? Participants no longer see it and cannot run their
			software on it. Its runs and evaluations stay in TIRA.
		</p>
		{#if deleteFailure}<p class="failure" role="alert">{deleteFailure}</p>{/if}
	</Modal>
{/if}

<style>
	.name,
	.id {
		display: block;
		min-width: 10rem;
		white-space: normal;
		overflow-wrap: anywhere;
	}

	.name {
		font-weight: 600;
	}

	.id {
		color: var(--color-text-muted);
		font-size: 0.75rem;
	}

	.confirm {
		margin: 0.25rem 0 0.5rem;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.failure {
		margin: 0;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.spacer {
		flex: 1;
	}

	.download {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		height: 2.25rem;
		padding: 0 0.625rem 0 0.5rem;
		border-radius: 1.125rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 600;
		text-decoration: none;
	}

	.download:hover {
		background: var(--color-primary-tint);
		color: var(--color-primary);
	}
</style>
