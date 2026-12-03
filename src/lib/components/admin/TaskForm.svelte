<!--
	@component
	The form to create a task, or to edit one: the same steps either way, filled with the task's
	settings when editing. It is a modal that is open while mounted. `onsubmit` saves the settings;
	while it runs the form waits, and if it rejects, the form shows why and stays open.
-->
<script lang="ts">
	import { ADVANCED_TASK_SETTINGS, type TaskSettings } from '#lib/data/model.ts';
	import { DOCS_URL } from '#lib/links.ts';
	import ListField from '../form/ListField.svelte';
	import SelectField from '../form/SelectField.svelte';
	import Switch from '../form/Switch.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import TextField from '../form/TextField.svelte';
	import Icon from '../icons/Icon.svelte';
	import { assignment, code, database, openInNew, science, search } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import ChoiceCards from '../submit/ChoiceCards.svelte';
	import StepNav from '../wizard/StepNav.svelte';
	import WizardFooter from '../wizard/WizardFooter.svelte';
	import { describeFailure } from './failure.ts';
	import FormHeading from './FormHeading.svelte';
	import FormSection from './FormSection.svelte';
	import { ADVANCED_LABELS, TASK_FORM_STEPS, TaskFormState } from './task-form.svelte.ts';

	const HEADINGS = {
		intro: {
			title: 'Before you start',
			lead: 'You can add a task without preparation. These four parts make taking part easier; you can add or change each of them later.'
		},
		details: {
			title: 'Name and describe the task',
			lead: 'Participants see this on the task page and in the task list.'
		},
		participation: {
			title: 'Decide who takes part, and how',
			lead: 'How teams register, what participants are told, and how their software runs.'
		}
	} as const;

	const PREPARATION = [
		{
			icon: science,
			title: 'A smoke test dataset',
			text: 'A tiny public dataset, around five inputs, so participants learn within seconds whether their software reads and writes the right format.'
		},
		{
			icon: assignment,
			title: 'An evaluator',
			text: 'A Docker image that checks the outputs of a submission against the ground truth and measures how good they are. TIRA has evaluators for many kinds of tasks.'
		},
		{
			icon: database,
			title: 'Datasets',
			text: 'Inputs and ground truth, in any format. Participants see their outputs on public datasets; on test datasets, outputs and scores stay hidden from them.'
		},
		{
			icon: code,
			title: 'Baselines',
			text: 'The code of a simple solution, its published Docker image and how to build it, so participants have a working starting point.'
		}
	];

	let {
		task,
		organizers = [],
		teams = [],
		canFeature = false,
		onclose,
		onsubmit
	}: {
		/** The task to edit; without it, the form creates a task. */
		task?: TaskSettings;
		/** The organizers the viewer can create tasks for. Only used when creating. */
		organizers?: readonly string[];
		/** Teams to suggest for a closed task, e.g. those already registered. */
		teams?: readonly string[];
		/** Featured tasks are chosen by TIRA's admins. */
		canFeature?: boolean;
		onclose: () => void;
		/** Saves the settings; reject to keep the form open with the reason. */
		onsubmit: (settings: TaskSettings) => Promise<void>;
	} = $props();

	// The form edits a copy: the settings it was opened with stay as they are until it is saved.
	// svelte-ignore state_referenced_locally
	const form = new TaskFormState(task, organizers);
	let busy = $state(false);
	let failure: string | undefined = $state();

	const heading = $derived(HEADINGS[form.step]);
	// Editing starts after the intro, so going back from there cancels, as from the intro.
	const isFirstStep = $derived(
		form.stepIndex === 0 || (form.mode === 'edit' && form.stepIndex === 1)
	);

	async function next() {
		if (!form.next()) return;
		busy = true;
		failure = undefined;
		try {
			await onsubmit(form.toSettings());
		} catch (reason) {
			failure = describeFailure(reason);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet nav()}
	<StepNav
		steps={TASK_FORM_STEPS}
		current={form.stepIndex}
		ongo={(index) => form.goToStep(index)}
	/>
{/snippet}

{#snippet headingContent()}
	<FormHeading title={heading.title} lead={heading.lead} {failure} />
{/snippet}

{#snippet footer()}
	<WizardFooter
		backLabel={isFirstStep ? 'Cancel' : 'Back'}
		onback={isFirstStep ? onclose : () => form.back()}
		blocker={busy ? 'Saving…' : form.blocker}
		nextLabel={form.nextLabel}
		last={form.isLastStep}
		{busy}
		onnext={next}
	/>
{/snippet}

<Modal title={form.title} {onclose} {nav} heading={headingContent} {footer} scrollKey={form.step}>
	<div class="stack">
		{#if form.step === 'intro'}
			<ul class="preparation">
				{#each PREPARATION as part (part.title)}
					<li>
						<span class="icon"><Icon path={part.icon} size={22} /></span>
						<span>
							<strong>{part.title}</strong>
							<span class="text">{part.text}</span>
						</span>
					</li>
				{/each}
			</ul>
			<a class="docs" href={DOCS_URL} target="_blank" rel="external noopener noreferrer">
				<Icon path={openInNew} size={18} />Evaluators and baselines in the documentation
			</a>
		{:else if form.step === 'details'}
			<FormSection title="About the task">
				{#if form.mode === 'create' && organizers.length !== 1}
					<SelectField
						label="Organizer"
						options={organizers.map((id) => ({ value: id, label: id }))}
						placeholder="Choose an organizer"
						bind:value={form.organizerId}
						help="The organizer runs the task; its members can change it."
					/>
				{/if}
				<TextField label="Name" bind:value={form.name} />
				<TextField
					label="ID"
					value={form.taskId}
					readonly
					monospace
					help={form.mode === 'edit'
						? 'The ID is part of the task’s address and cannot change.'
						: 'Made from the name. It becomes part of the task’s address and cannot change later.'}
				/>
				<TextAreaField label="Description" bind:value={form.description} rows={4} />
				<TextField
					label="Website"
					type="url"
					bind:value={form.website}
					error={form.websiteError}
					help="The page of the task or its event, e.g. on pan.webis.de."
				/>
				{#if canFeature}
					<Switch
						bind:checked={form.featured}
						label="Featured"
						description="Shows the task at the top of the task list and on the start page."
					/>
				{/if}
			</FormSection>
			<FormSection title="Kind of task">
				<ChoiceCards
					label="Kind of task"
					value={form.type}
					onselect={(type) => (form.type = type)}
					options={[
						{
							value: 'standard',
							title: 'Standard',
							description: 'Software writes predictions in any format; an evaluator scores them.',
							icon: assignment
						},
						{
							value: 'ir',
							title: 'Information retrieval',
							description:
								'Runs are rankings scored with IR measures; software can re-rank with ir_datasets.',
							icon: search
						}
					]}
				/>
			</FormSection>
		{:else}
			<FormSection title="Registration">
				<Switch
					bind:checked={form.requireRegistration}
					label="Teams register before they submit"
					description="You see who takes part and can contact them."
				/>
				<Switch
					bind:checked={form.requireGroups}
					label="Participants submit as a team"
					description="Nobody can submit on their own."
				/>
				<Switch
					bind:checked={form.restrictGroups}
					label="Only listed teams can register"
					description="For closed tasks, e.g. a course."
				/>
				{#if form.restrictGroups}
					<ListField
						label="Teams that can register"
						bind:values={form.allowedTeams}
						suggestions={teams.map((value) => ({ value }))}
						placeholder="Add a team"
						help="Paste a list of teams to add them all at once."
						monospace
					/>
				{/if}
			</FormSection>
			<FormSection
				title="Help for participants"
				description="Shown where participants submit, as an example of how their software is called."
			>
				<TextField
					label="Example command"
					bind:value={form.helpCommand}
					monospace
					help="Use $inputDataset and $outputDir for the input and output directories."
				/>
				<TextAreaField label="Explanation of the command" bind:value={form.helpText} />
			</FormSection>
			<FormSection title="Submissions">
				<Switch
					bind:checked={form.hideCliUpload}
					label="Upload runs only through the website"
					description="Hides the upload with the TIRA client."
				/>
				<Switch
					bind:checked={form.allowNetworkAccessOnRequest}
					label="Software may ask for network access"
					description="You decide on each request."
				/>
			</FormSection>
			{#if form.type === 'ir'}
				<FormSection
					title="Re-ranking with ir_datasets"
					description="How TIRA prepares the documents that re-ranking software gets."
				>
					<TextField label="Docker image" bind:value={form.irImage} monospace />
					<TextField label="Command" bind:value={form.irCommand} monospace />
					<TextField label="Resource" bind:value={form.irResource} monospace />
				</FormSection>
			{/if}
			<details class="advanced" open={Object.keys(form.advancedErrors).length > 0}>
				<summary>Advanced settings (JSON)</summary>
				<div class="advanced-fields">
					{#each ADVANCED_TASK_SETTINGS as key (key)}
						<TextAreaField
							label={ADVANCED_LABELS[key]}
							bind:value={form.advanced[key]}
							error={form.advancedErrors[key]}
							monospace
						/>
					{/each}
				</div>
			</details>
		{/if}
	</div>
</Modal>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.preparation {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.625rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.preparation li {
		display: flex;
		gap: 0.75rem;
		padding: 0.875rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
	}

	.icon {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 0.75rem;
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.preparation strong {
		display: block;
		line-height: 1.5rem;
	}

	.text {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.3rem;
	}

	.docs {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		align-self: flex-start;
		margin-top: 0.25rem;
		font-size: 0.875rem;
		font-weight: 600;
	}

	.advanced {
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
	}

	.advanced summary {
		padding: 0.875rem 1.125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.advanced-fields {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 0 1.125rem 1.125rem;
	}

	@media (width < 720px) {
		.preparation {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
