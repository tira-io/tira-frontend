<!--
	@component
	The guided flow to submit to a task: code, a Docker image or runs, whatever the organizers accept.
	It is a modal that is open while mounted. Code and Docker images are submitted with the TIRA
	client or a GitHub Action, so those routes end with instructions; a run is uploaded, and a
	Hugging Face model imported, by the last step itself. If TIRA refuses that, the wizard stays open
	and says why.

	`onclose` is called when the user leaves, `ondone` with a notice for the page when they finish
	the last step (followed by `onclose`). An upload goes on if the user closes the wizard meanwhile;
	`ondone` then reports how it ended.
-->
<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { SubmissionService, Submitter, Task, TaskDataset } from '#lib/data/index.ts';
	import type { UploadGroupDetails } from '#lib/data/model.ts';
	import { submissionOptionsOf } from '#lib/data/submission-options.ts';
	import { DOCS_URL, FORUM_URL, organizerContactUrl } from '#lib/links.ts';
	import { isSignedOut } from '../admin/failure.ts';
	import { Resource } from '../admin/resource.svelte.ts';
	import Icon from '../icons/Icon.svelte';
	import { chat, mail, openInNew } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import StepNav from '../wizard/StepNav.svelte';
	import WizardFooter from '../wizard/WizardFooter.svelte';
	import { CliTokenState, type CliTokenLoader } from './cli-token.svelte.ts';
	import type { WizardCompletion } from './flow.ts';
	import { HEADINGS } from './headings.ts';
	import { describeSendFailure, send } from './send.ts';
	import { WizardState } from './wizard.svelte.ts';
	import WizardScreen from './WizardScreen.svelte';

	/** The group the backend creates by itself; as in the old frontend, it is no approach to choose. */
	const DEFAULT_GROUP = 'default upload';

	let {
		task,
		datasets,
		submitter,
		onclose,
		ondone,
		onsubmitted,
		submissions,
		loadUploadGroups,
		loadCliToken,
		submissionsHref,
		loginHref,
		onsignedout
	}: {
		task: Pick<Task, 'id' | 'name' | 'organizer' | 'submissionOptions'>;
		/** The datasets of the task; empty until they are loaded. */
		datasets: readonly TaskDataset[];
		/** The signed-in user and the team they chose on the Submit button. */
		submitter: Submitter;
		onclose: () => void;
		/** The message to show the user after the last step. */
		ondone?: (completion: WizardCompletion) => void;
		/** TIRA has a new run or upload group, e.g. to load the team's submissions again. */
		onsubmitted?: () => void;
		/** Pass `getSubmissionService` from `#lib/data`. */
		submissions: () => Promise<SubmissionService>;
		/** The upload groups of the submitter's team on the task. */
		loadUploadGroups: () => Promise<readonly UploadGroupDetails[]>;
		/** Loads the client token of the submitter's team (see `createCliTokenLoader`). */
		loadCliToken: CliTokenLoader;
		/** The team's Submissions pages, where software and upload groups are imported. */
		submissionsHref: { readonly software: string; readonly uploads: string };
		/** Where to sign in again if the session ends while the wizard is open. */
		loginHref: string;
		/** Called when the backend says the session has ended. */
		onsignedout?: () => void;
	} = $props();

	const reportSignedOut = (reason: unknown) => {
		if (isSignedOut(reason)) onsignedout?.();
	};
	const groups = new Resource(async () => {
		const loaded = await loadUploadGroups();
		return loaded
			.filter(({ name }) => name !== DEFAULT_GROUP)
			.map(({ id, name }) => ({ id, name: name || id }));
	}, reportSignedOut);
	const wizard = new WizardState(() => ({
		options: submissionOptionsOf(task),
		datasets,
		groups: groups.value ?? []
	}));
	// The token belongs to this wizard: it is gone once the wizard closes.
	const token = new CliTokenState(
		() => loadCliToken(),
		() => onsignedout?.()
	);
	const heading = $derived(HEADINGS[wizard.screen]);
	const contactUrl = $derived(
		task.organizer && organizerContactUrl(task.organizer.id, `Request on ${task.name}`)
	);

	$effect(() => {
		if (wizard.screen === 'runs-group') void groups.ensure();
	});

	/** Where to download the GitHub Action. Nothing is requested before the user clicks the link. */
	let actionTemplateUrl: string | undefined = $state();
	onMount(async () => {
		try {
			actionTemplateUrl = (await submissions()).getActionTemplateUrl(submitter, task.id);
		} catch (reason) {
			console.error('The link to the GitHub action could not be created:', reason);
		}
	});

	/** The last step is sending the run or the model. */
	let busy = $state(false);
	let failure: string | undefined = $state();
	let closed = false;
	onDestroy(() => (closed = true));

	function back() {
		failure = undefined;
		if (!wizard.back()) onclose();
	}

	async function next() {
		if (busy || wizard.blocker) return;
		failure = undefined;
		const { completion, sends } = wizard;
		if (sends) {
			busy = true;
			const groupCount = wizard.groups.length;
			try {
				await send(wizard, { taskId: task.id, submitter, submissions });
			} catch (reason) {
				reportSignedOut(reason);
				// The group for the run was created before the run was refused.
				if (wizard.groups.length > groupCount) onsubmitted?.();
				const message = describeSendFailure(reason, sends);
				if (closed) {
					ondone?.({
						kind: 'error',
						title: sends === 'run' ? 'Run not uploaded' : 'Model not imported',
						description: message
					});
				} else failure = message;
				return;
			} finally {
				busy = false;
			}
			if (sends === 'run') onsubmitted?.();
		}
		if (!wizard.next()) return;
		if (completion) ondone?.(completion);
		if (!closed) onclose();
	}
</script>

{#snippet nav()}
	<StepNav
		steps={wizard.steps}
		current={wizard.stepIndex}
		ongo={(index) => {
			if (busy) return;
			failure = undefined;
			wizard.goToStep(index);
		}}
		progress={wizard.progress}
	/>
{/snippet}

{#snippet headingContent()}
	<h3>{heading.title}</h3>
	<p>{heading.lead}</p>
{/snippet}

{#snippet aside()}
	<section class="card">
		<h4>Task</h4>
		<strong>{task.name}</strong>
	</section>
	<section class="card">
		<h4>Team</h4>
		<strong>{submitter.teamId}</strong>
	</section>
	{#if wizard.choices.length > 0}
		<section class="card">
			<h4>Your choices</h4>
			<dl>
				{#each wizard.choices as choice (choice.name)}
					<div>
						<dt>{choice.name}</dt>
						<dd>{choice.value}</dd>
					</div>
				{/each}
			</dl>
		</section>
	{/if}
	<section class="card">
		<h4>Need help?</h4>
		<a href={DOCS_URL} target="_blank" rel="external noopener noreferrer">
			<Icon path={openInNew} size={18} />Documentation
		</a>
		<a href={FORUM_URL} target="_blank" rel="external noopener noreferrer">
			<Icon path={chat} size={18} />Ask in the forum
		</a>
		{#if contactUrl}
			<a href={contactUrl} target="_blank" rel="external noopener noreferrer">
				<Icon path={mail} size={18} />Contact the organizers ({task.organizer?.name})
			</a>
		{/if}
	</section>
{/snippet}

{#snippet footer()}
	<WizardFooter
		backLabel={wizard.started ? (wizard.stepIndex === 0 ? 'Change type' : 'Back') : 'Cancel'}
		onback={back}
		blocker={wizard.blocker}
		nextLabel={busy ? (wizard.sends === 'model' ? 'Importing…' : 'Uploading…') : wizard.nextLabel}
		{busy}
		last={wizard.isLastStep}
		onnext={() => void next()}
	/>
{/snippet}

<Modal
	title={wizard.title}
	{onclose}
	{nav}
	heading={headingContent}
	{aside}
	{footer}
	scrollKey={wizard.screen}
>
	{#if failure}<p class="failure" role="alert">{failure}</p>{/if}
	<WizardScreen
		{wizard}
		{task}
		{groups}
		{token}
		{loginHref}
		{contactUrl}
		{actionTemplateUrl}
		{submissionsHref}
		{onclose}
	/>
	{#if busy && wizard.sends === 'model'}
		<p class="hint" role="status">TIRA downloads the model now. This can take a few minutes.</p>
	{/if}
</Modal>

<style>
	h3 {
		margin: 0;
		font-size: 1.375rem;
		line-height: 1.75rem;
		letter-spacing: -0.3px;
	}

	h3 + p {
		max-width: 47.5rem;
		margin: 0.125rem 0 0;
		color: var(--color-text-muted);
		font-size: 0.9rem;
		line-height: 1.35rem;
	}

	.card {
		display: flex;
		flex-direction: column;
		padding: 0.75rem 0.875rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	h4 {
		margin: 0 0 0.375rem;
		color: var(--color-text-muted);
		font-size: 0.75rem;
		letter-spacing: 0.4px;
		line-height: 1rem;
		text-transform: uppercase;
	}

	dl {
		margin: 0;
	}

	dl div {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		padding-block: 0.375rem;
		border-block-end: 1px solid var(--color-surface-mid);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	dl div:last-child {
		border-block-end: 0;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		font-weight: 600;
		text-align: end;
	}

	.card a {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2rem;
		font-size: 0.875rem;
		font-weight: 600;
	}

	.failure {
		margin: 0 0 0.75rem;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
		overflow-wrap: anywhere;
	}

	.hint {
		margin: 0.75rem 0 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	@media (width < 720px) {
		h3 {
			font-size: 1.25rem;
			line-height: 1.625rem;
		}
	}
</style>
