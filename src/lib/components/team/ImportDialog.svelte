<!--
	@component
	Imports a submission of the team from another task, like the old "Import Submission from Other
	Task" form. The team's submissions are loaded when the dialog opens.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { ImportableSubmission, TaskId } from '#lib/data/model.ts';
	import { describeFailure } from '../admin/failure.ts';
	import SelectField from '../form/SelectField.svelte';
	import { cloudDownload } from '../icons/icons.ts';
	import FormDialog from './FormDialog.svelte';
	import { importableInto } from './submissions.ts';

	let {
		kind,
		taskId,
		load,
		onclose,
		onimport
	}: {
		kind: ImportableSubmission['kind'];
		taskId: TaskId;
		/** Loads the team's submissions in all tasks. */
		load: () => Promise<ImportableSubmission[]>;
		onclose: () => void;
		onimport: (submission: ImportableSubmission) => Promise<void>;
	} = $props();

	let submissions: ImportableSubmission[] | undefined = $state();
	let loadFailure: string | undefined = $state();
	let chosen = $state('');
	let error: string | undefined = $state();

	onMount(async () => {
		try {
			submissions = importableInto(await load(), kind, taskId);
		} catch (reason) {
			loadFailure = describeFailure(reason);
		}
	});

	const options = $derived(
		(submissions ?? []).map(({ id, name, taskId }) => ({ value: id, label: `${name} (${taskId})` }))
	);
	const noun = $derived(kind === 'docker' ? 'Docker software' : 'upload group');

	async function importChosen() {
		const submission = submissions?.find(({ id }) => id === chosen);
		error = submission ? undefined : `Choose the ${noun} to import.`;
		if (submission) await onimport(submission);
	}
</script>

<FormDialog
	title="Import {noun}"
	submitLabel="Import"
	submitIcon={cloudDownload}
	compact
	{onclose}
	onsubmit={importChosen}
>
	{#if loadFailure}
		<p class="failure" role="alert">{loadFailure}</p>
	{:else if submissions === undefined}
		<p class="muted" aria-busy="true">Loading your submissions in other tasks…</p>
	{:else if submissions.length === 0}
		<p class="muted">Your team has no {noun} in other tasks.</p>
	{:else}
		<p class="muted">A copy is added to this task; the original stays in its task.</p>
		<SelectField label={noun} {options} bind:value={chosen} placeholder="Choose a {noun}" {error} />
	{/if}
</FormDialog>

<style>
	p {
		margin: 0;
	}

	.muted {
		color: var(--color-text-muted);
	}

	.failure {
		color: var(--color-error);
	}
</style>
