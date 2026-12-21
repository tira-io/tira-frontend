<!--
	@component
	Starts a software of the team on a dataset, like the run form of the old frontend: resources, the
	dataset (re-rankers: the runs to re-rank instead), a value per environment variable the software
	declares, and what each declared directory contains. The values of environment variables can be
	secrets: they are sent with the run and nowhere else, not even in messages.
-->
<script lang="ts">
	import type {
		ComputeResources,
		ReRankingDataset,
		SoftwareRunRequest,
		TeamSoftwareEntry
	} from '#lib/data/model.ts';
	import SegmentedControl from '../form/SegmentedControl.svelte';
	import SelectField from '../form/SelectField.svelte';
	import TextField from '../form/TextField.svelte';
	import { memory } from '../icons/icons.ts';
	import FormDialog from './FormDialog.svelte';
	import {
		envKey,
		initialRunForm,
		MOUNT_CHOICE_LABELS,
		MOUNT_CHOICES,
		mountKey,
		toRunRequest,
		validateRunForm,
		type RunFormErrors
	} from './run-form.ts';

	let {
		software,
		datasets,
		resources,
		reRankingDatasets,
		onclose,
		onrun
	}: {
		software: TeamSoftwareEntry;
		/** The task's datasets. */
		datasets: readonly { readonly id: string; readonly name: string }[];
		resources: readonly ComputeResources[];
		/** For re-rankers; `undefined` while loading. */
		reRankingDatasets?: readonly ReRankingDataset[];
		onclose: () => void;
		onrun: (request: SoftwareRunRequest) => Promise<void>;
	} = $props();

	// svelte-ignore state_referenced_locally
	const form = $state(initialRunForm(software, resources));
	let errors: RunFormErrors = $state({});

	const resourceOptions = $derived(resources.map(({ id, label }) => ({ value: id, label })));
	const datasetOptions = $derived(datasets.map(({ id, name }) => ({ value: id, label: name })));
	const reRankingOptions = $derived(
		(reRankingDatasets ?? []).map(({ id, name }) => ({ value: id, label: name }))
	);
	const mountOptions = MOUNT_CHOICES.map((value) => ({ value, label: MOUNT_CHOICE_LABELS[value] }));
	const id = $props.id();

	async function run() {
		errors = validateRunForm(form, software);
		if (Object.keys(errors).length > 0) return;
		await onrun(toRunRequest(form, software));
	}

	function pickFile(name: string, event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		form.mounts[name].file = input.files?.[0];
	}
</script>

<FormDialog
	title="Run {software.name}"
	submitLabel="Run"
	submitIcon={memory}
	{onclose}
	onsubmit={run}
>
	<SelectField
		label="Resources"
		options={resourceOptions}
		bind:value={form.resources}
		placeholder={resources.length === 0 ? 'No resources available' : undefined}
		error={errors.resources}
	/>
	{#if software.reRanker}
		<SelectField
			label="Runs to re-rank"
			options={reRankingOptions}
			bind:value={form.reRankingDatasetId}
			placeholder={reRankingDatasets ? 'Choose the runs to re-rank' : 'Loading…'}
			error={errors.reRankingDatasetId}
			help="The software runs on the dataset these runs were made on."
		/>
	{:else}
		<SelectField
			label="Dataset"
			options={datasetOptions}
			bind:value={form.datasetId}
			placeholder="Choose a dataset"
			error={errors.datasetId}
		/>
	{/if}

	{#if software.environmentVariables.length > 0}
		<fieldset>
			<legend>Environment variables</legend>
			<p class="note">Set when the software runs. TIRA does not show them again.</p>
			{#each software.environmentVariables as name (name)}
				<TextField
					label={name}
					bind:value={form.environment[name]}
					error={errors[envKey(name)]}
					monospace
				/>
			{/each}
		</fieldset>
	{/if}

	{#if software.mounts.length > 0}
		<fieldset>
			<legend>Mounted directories</legend>
			{#each software.mounts as name (name)}
				{@const mount = form.mounts[name]}
				{@const error = errors[mountKey(name)]}
				<div class="mount">
					<code class="mount-name">{name}</code>
					<SegmentedControl
						label="Content of {name}"
						options={mountOptions}
						bind:value={mount.choice}
					/>
					{#if mount.choice === 'output-of'}
						<TextField label="Run ID" bind:value={mount.runId} {error} monospace />
					{:else if mount.choice === 'upload'}
						<label class="file" for="{id}-{name}">ZIP archive with the content of {name}</label>
						<input
							id="{id}-{name}"
							type="file"
							accept=".zip,application/zip"
							aria-invalid={!!error}
							aria-describedby={error ? `${id}-${name}-error` : undefined}
							onchange={(event) => pickFile(name, event)}
						/>
						{#if error}<p id="{id}-{name}-error" class="error">{error}</p>{/if}
					{/if}
				</div>
			{/each}
		</fieldset>
	{/if}
</FormDialog>

<style>
	fieldset {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin: 0;
		padding: 0.875rem 1rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		min-width: 0;
	}

	legend {
		padding: 0 0.25rem;
		font-weight: 600;
	}

	.note {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.mount {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
	}

	.mount + .mount {
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-outline-variant);
	}

	.mount > :global(*) {
		max-width: 100%;
	}

	.mount-name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.file {
		font-size: 0.875rem;
	}

	.error {
		margin: 0;
		color: var(--color-error);
		font-size: 0.8125rem;
	}
</style>
