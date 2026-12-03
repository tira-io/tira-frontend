<!--
	@component
	The guided flow to submit to a task: code, a Docker image, runs or a model. It is a modal that is
	open while mounted. `onclose` is called when the user leaves, `ondone` with a notice for the
	page when they finish the last step (followed by `onclose`). Only the client token is real: it is
	loaded from the backend when the user reveals or copies it. Nothing is submitted yet.
-->
<script lang="ts">
	import type { Submitter, Task } from '#lib/data/index.ts';
	import Icon from '../icons/Icon.svelte';
	import { chat, mail, openInNew } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import type { NotificationContent } from '../notification/notifications.svelte.ts';
	import StepNav from '../wizard/StepNav.svelte';
	import WizardFooter from '../wizard/WizardFooter.svelte';
	import { CliTokenState, type CliTokenLoader } from './cli-token.svelte.ts';
	import { HEADINGS } from './headings.ts';
	import { LINKS } from './sample.ts';
	import { WizardState } from './wizard.svelte.ts';
	import WizardScreen from './WizardScreen.svelte';

	let {
		task,
		submitter,
		onclose,
		ondone,
		loadCliToken,
		loginHref,
		onsignedout
	}: {
		task: Pick<Task, 'id' | 'name'>;
		/** The signed-in user and the team they chose on the Submit button. */
		submitter: Submitter;
		onclose: () => void;
		/** The message to show the user after the last step. */
		ondone?: (completion: NotificationContent) => void;
		/** Loads the client token of the submitter's team (see `createCliTokenLoader`). */
		loadCliToken: CliTokenLoader;
		/** Where to sign in again if the session ends while the wizard is open. */
		loginHref: string;
		/** Called when the backend says the session has ended. */
		onsignedout?: () => void;
	} = $props();

	const wizard = new WizardState();
	// The token belongs to this wizard: it is gone once the wizard closes.
	const token = new CliTokenState(
		() => loadCliToken(),
		() => onsignedout?.()
	);
	const heading = $derived(HEADINGS[wizard.screen]);

	function back() {
		if (!wizard.back()) onclose();
	}

	function next() {
		const completion = wizard.completion;
		if (!wizard.next()) return;
		if (completion) ondone?.(completion);
		onclose();
	}
</script>

{#snippet nav()}
	<StepNav
		steps={wizard.steps}
		current={wizard.stepIndex}
		ongo={(index) => wizard.goToStep(index)}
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
		<a href={LINKS.documentation} target="_blank" rel="external noopener noreferrer">
			<Icon path={openInNew} size={18} />Documentation
		</a>
		<a href={LINKS.forum} target="_blank" rel="external noopener noreferrer">
			<Icon path={chat} size={18} />Ask in the forum
		</a>
		<a href={LINKS.organizers} target="_blank" rel="external noopener noreferrer">
			<Icon path={mail} size={18} />Contact the organizers (Webis)
		</a>
	</section>
{/snippet}

{#snippet footer()}
	<WizardFooter
		backLabel={wizard.started ? (wizard.stepIndex === 0 ? 'Change type' : 'Back') : 'Cancel'}
		onback={back}
		blocker={wizard.blocker}
		nextLabel={wizard.nextLabel}
		last={wizard.isLastStep}
		onnext={next}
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
	<WizardScreen {wizard} {task} {token} {loginHref} />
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

	@media (width < 720px) {
		h3 {
			font-size: 1.25rem;
			line-height: 1.625rem;
		}
	}
</style>
