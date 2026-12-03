<!--
	@component
	The form to create a dataset of a task, or to edit one: the same steps either way, filled with
	the dataset's settings when editing. It is a modal that is open while mounted. `onsubmit` saves
	the settings and uploads the chosen files; if it rejects, the form shows why and stays open.
-->
<script lang="ts">
	import type { DatasetSettings, TaskId } from '#lib/data/model.ts';
	import { isZipUrl } from '#lib/zip.ts';
	import { formatBytes } from '../files/format.ts';
	import ListField from '../form/ListField.svelte';
	import SelectField from '../form/SelectField.svelte';
	import Switch from '../form/Switch.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import TextField from '../form/TextField.svelte';
	import {
		assignment,
		cloudDownload,
		docker,
		folderUpload,
		lock,
		schedule,
		science,
		upload,
		visibility
	} from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import ChoiceCards from '../submit/ChoiceCards.svelte';
	import FileDrop from '../submit/FileDrop.svelte';
	import StepNav from '../wizard/StepNav.svelte';
	import WizardFooter from '../wizard/WizardFooter.svelte';
	import {
		DATASET_FORM_STEPS,
		DatasetFormState,
		type DatasetSubmission
	} from './dataset-form.svelte.ts';
	import { describeFailure } from './failure.ts';
	import FormHeading from './FormHeading.svelte';
	import FormSection from './FormSection.svelte';
	import { DATASET_FORMATS, MEASURES, TRUTH_FORMATS } from './suggestions.ts';

	const HEADINGS = {
		basics: {
			title: 'Name the dataset and decide who sees it',
			lead: 'Training data is usually public, so participants can check their outputs. Test data stays confidential.'
		},
		data: {
			title: 'Provide the data',
			lead: 'Inputs are what participants’ software gets; the truth is what the evaluator compares the outputs with.'
		},
		evaluation: {
			title: 'Choose how runs are evaluated',
			lead: 'You can add or change the evaluator at any time; runs are evaluated again on request.'
		}
	} as const;

	let {
		taskId,
		dataset,
		irTask = false,
		onclose,
		onsubmit
	}: {
		taskId: TaskId;
		/** The dataset to edit; without it, the form creates a dataset. */
		dataset?: DatasetSettings;
		/** New datasets of IR tasks default to run files and the retrieval evaluator. */
		irTask?: boolean;
		onclose: () => void;
		/** Saves the dataset and uploads its files; reject to keep the form open with the reason. */
		onsubmit: (submission: DatasetSubmission) => Promise<void>;
	} = $props();

	// The form edits a copy: the settings it was opened with stay as they are until it is saved.
	// svelte-ignore state_referenced_locally
	const form = new DatasetFormState(taskId, dataset, { irTask });
	let busy = $state(false);
	let failure: string | undefined = $state();

	const heading = $derived(HEADINGS[form.step]);

	function back() {
		if (!form.back()) onclose();
	}

	async function next() {
		if (!form.next()) return;
		busy = true;
		failure = undefined;
		try {
			await onsubmit({
				settings: form.toSettings(),
				source: form.toSource(),
				uploads: form.uploads()
			});
		} catch (reason) {
			failure = describeFailure(reason);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet nav()}
	<StepNav
		steps={DATASET_FORM_STEPS}
		current={form.stepIndex}
		ongo={(index) => form.goToStep(index)}
	/>
{/snippet}

{#snippet headingContent()}
	<FormHeading title={heading.title} lead={heading.lead} {failure} />
{/snippet}

{#snippet footer()}
	<WizardFooter
		backLabel={form.stepIndex === 0 ? 'Cancel' : 'Back'}
		onback={back}
		blocker={busy ? 'Saving…' : form.blocker}
		nextLabel={form.nextLabel}
		last={form.isLastStep}
		{busy}
		onnext={next}
	/>
{/snippet}

{#snippet zipDrop(title: string, file: File | undefined, choose: (file?: File) => void)}
	<FileDrop
		{title}
		accept=".zip,application/zip"
		multiple={false}
		files={file ? [{ name: file.name, size: formatBytes(file.size) }] : []}
		onadd={([chosen]) => choose(chosen)}
		onremove={() => choose(undefined)}
	/>
{/snippet}

{#snippet zenodoFile(
	file: { url: string; directory: string; renameTo: string },
	label: string,
	error: string | undefined
)}
	<TextField
		label="Zenodo download address of the {label}"
		type="url"
		bind:value={file.url}
		{error}
	/>
	{#if isZipUrl(file.url)}
		<TextField
			label="Directory in the ZIP"
			bind:value={file.directory}
			monospace
			help="Leave empty to use the whole ZIP."
		/>
	{:else if file.url.trim()}
		<TextField
			label="File name"
			bind:value={file.renameTo}
			monospace
			help="The file is saved under this name."
		/>
	{/if}
{/snippet}

<Modal title={form.title} {onclose} {nav} heading={headingContent} {footer} scrollKey={form.step}>
	<div class="stack">
		{#if form.step === 'basics'}
			<FormSection title="About the dataset">
				<TextField label="Name" bind:value={form.name} />
				<TextField
					label="ID"
					value={form.mode === 'edit'
						? form.datasetId
						: form.datasetId && `${form.datasetId}-…-${form.split}`}
					readonly
					monospace
					help={form.mode === 'edit'
						? 'The ID cannot change. Participants use it with the TIRA client.'
						: 'Made from the name; TIRA adds the date and the split.'}
				/>
				<TextAreaField label="Description" bind:value={form.description} />
			</FormSection>
			{#if form.mode === 'create'}
				<FormSection title="Split" description="The split cannot change once the dataset exists.">
					<ChoiceCards
						label="Split"
						value={form.split}
						onselect={(split) => (form.split = split)}
						options={[
							{
								value: 'training',
								title: 'Training',
								description: 'Participants develop with it and usually see their outputs.',
								icon: science
							},
							{
								value: 'test',
								title: 'Test',
								description: 'For the final evaluation; inputs and outputs are usually hidden.',
								icon: lock
							}
						]}
					/>
				</FormSection>
			{/if}
			<FormSection title="Who sees what">
				<Switch
					bind:checked={() => form.confidential, (value) => (form.confidentialChoice = value)}
					label="Confidential"
					description="Participants cannot see the inputs, nor what their software wrote."
				/>
				<Switch
					bind:checked={form.visibleToParticipants}
					label="Visible to participants"
					description="Participants find the dataset on the task page and can run their software on it."
				/>
				<Switch
					bind:checked={form.leaderboardPublic}
					label="Public leaderboard"
					description="Everyone sees the published results."
				/>
			</FormSection>
			<FormSection
				title="Unblinding"
				description="Unblinded runs and scores are shown to their team without waiting for your review."
			>
				<Switch bind:checked={form.autoUnblindRuns} label="Unblind new runs" />
				<Switch bind:checked={form.autoUnblindEvaluations} label="Unblind new evaluations" />
			</FormSection>
		{:else if form.step === 'data'}
			<FormSection title="Source">
				{#if form.mode === 'edit'}
					<p class="status">
						{form.hasData === false
							? 'TIRA holds no data for this dataset yet.'
							: 'Uploaded files replace the current data.'}
					</p>
				{/if}
				<ChoiceCards
					label="Source of the data"
					value={form.origin}
					onselect={(origin) => (form.origin = origin)}
					options={[
						{
							value: 'upload',
							title: form.mode === 'edit' ? 'Upload new files' : 'Upload files',
							description: 'A ZIP with the inputs and one with the truth, from your computer.',
							icon: upload
						},
						...(form.mode === 'create'
							? [
									{
										value: 'zenodo' as const,
										title: 'Download from Zenodo',
										description: 'TIRA fetches the files, so large datasets need no upload.',
										icon: cloudDownload
									}
								]
							: []),
						{
							value: 'ir-datasets',
							title: 'Import with ir_datasets',
							description: 'A Docker image creates the inputs and the truth.',
							icon: folderUpload
						},
						{
							value: 'later',
							title: form.mode === 'edit' ? 'Keep the current data' : 'Add data later',
							description: 'You can upload files whenever you are ready.',
							icon: schedule
						}
					]}
				/>
			</FormSection>
			{#if form.origin === 'upload'}
				<FormSection title="Files">
					{@render zipDrop(
						'Drop the inputs here (ZIP)',
						form.inputsFile,
						(file) => (form.inputsFile = file)
					)}
					{@render zipDrop(
						'Drop the truth here (ZIP)',
						form.truthsFile,
						(file) => (form.truthsFile = file)
					)}
				</FormSection>
			{:else if form.origin === 'zenodo'}
				<FormSection title="Files on Zenodo">
					{@render zenodoFile(form.zenodoInputs, 'inputs', form.errors.zenodoInputs)}
					{@render zenodoFile(form.zenodoTruths, 'truth', form.errors.zenodoTruths)}
				</FormSection>
			{:else if form.origin === 'ir-datasets'}
				<FormSection title="Import">
					<TextField label="Docker image" bind:value={form.irdsImage} monospace />
					<TextField label="Command for the inputs" bind:value={form.irdsCommand} monospace />
					<TextField label="Command for the truth" bind:value={form.irdsTruthCommand} monospace />
				</FormSection>
			{/if}
			<FormSection
				title="Formats"
				description="TIRA checks submissions against these formats before they are evaluated."
			>
				<TextField
					label="Name of uploaded runs"
					bind:value={form.uploadName}
					monospace
					help="Uploaded run files are saved under this name."
				/>
				<ListField
					label="Formats of the inputs"
					bind:values={form.format}
					suggestions={DATASET_FORMATS}
					placeholder="Add a format"
					monospace
				/>
				{#if form.format.length > 0}
					<TextAreaField
						label="Format settings (JSON)"
						bind:value={form.formatConfiguration}
						error={form.errors.formatConfiguration}
						monospace
					/>
				{/if}
				<ListField
					label="Formats of the truth"
					bind:values={form.truthFormat}
					suggestions={TRUTH_FORMATS}
					placeholder="Add a format"
					monospace
				/>
				{#if form.truthFormat.length > 0}
					<TextAreaField
						label="Truth format settings (JSON)"
						bind:value={form.truthFormatConfiguration}
						error={form.errors.truthFormatConfiguration}
						monospace
					/>
				{/if}
			</FormSection>
			<FormSection title="Links to other services" description="Optional.">
				<TextField label="ir_datasets ID" bind:value={form.irDatasetsId} monospace />
				<TextField label="ChatNoir index" bind:value={form.chatnoirId} monospace />
			</FormSection>
		{:else}
			<FormSection title="Evaluator">
				<ChoiceCards
					label="Evaluator"
					value={form.evaluatorKind}
					onselect={(kind) => (form.evaluatorKind = kind)}
					options={[
						{
							value: 'trusted',
							title: 'A TIRA evaluator',
							description:
								'For retrieval, classification and text generation, with the measures you pick.',
							icon: assignment,
							badge: 'Recommended'
						},
						{
							value: 'docker',
							title: 'Your own evaluator',
							description: 'A Docker image that TIRA runs in a sandbox.',
							icon: docker
						},
						{
							value: 'none',
							title: 'Decide later',
							description: 'Runs wait for an evaluator; nothing is scored yet.',
							icon: visibility
						}
					]}
				/>
			</FormSection>
			{#if form.evaluatorKind === 'trusted'}
				<FormSection title="Measures">
					<SelectField
						label="Kind of task"
						bind:value={form.trustedEvaluator}
						options={[
							{ value: 'retrieval', label: 'Retrieval' },
							{ value: 'classification', label: 'Classification' },
							{ value: 'generation', label: 'Text generation' }
						]}
					/>
					<ListField
						label="Measures"
						bind:values={form.measures}
						suggestions={MEASURES[form.trustedEvaluator]}
						placeholder="Add a measure"
						monospace
						help="Pick from the suggestions, or type any measure the evaluator knows."
					/>
					{#if form.trustedEvaluator === 'classification'}
						<TextAreaField
							label="Evaluator arguments (JSON)"
							bind:value={form.additionalArgs}
							error={form.errors.additionalArgs}
							monospace
						/>
					{/if}
				</FormSection>
			{:else if form.evaluatorKind === 'docker'}
				<FormSection
					title="Evaluator image"
					description="The command gets the outputs in $inputRun and the truth in $inputDataset, and writes the scores to $outputDir."
				>
					<TextField label="Docker image" bind:value={form.evaluatorImage} monospace />
					<TextField label="Command" bind:value={form.evaluatorCommand} monospace />
				</FormSection>
			{/if}
		{/if}
	</div>
</Modal>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.status {
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}
</style>
