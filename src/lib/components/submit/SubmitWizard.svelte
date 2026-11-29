<!--
	@component
	The guided flow to submit to a task: code, a Docker image, runs or a model. It is a modal that is
	open while mounted. `onclose` is called when the user leaves, `ondone` with a notice for the
	page when they finish the last step (followed by `onclose`). Only the client token is real: it is
	loaded from the backend when the user reveals or copies it. Nothing is submitted yet.
-->
<script lang="ts">
	import type { Submitter, Task } from '#lib/data/index.ts';
	import Button from '../button/Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { arrowBack, arrowForward, check, chat, mail, openInNew } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import type { NotificationContent } from '../notification/notifications.svelte.ts';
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
	<ol class="steps" aria-label="Steps">
		{#each wizard.steps as step, index (step.screen)}
			{@const done = index < wizard.stepIndex}
			<li class={['step', { active: index === wizard.stepIndex, done }]}>
				<button
					type="button"
					disabled={index > wizard.stepIndex}
					aria-current={index === wizard.stepIndex ? 'step' : undefined}
					onclick={() => wizard.goToStep(index)}
				>
					<span class="dot">
						{#if done}<Icon path={check} size={16} />{:else}{index + 1}{/if}
					</span>
					{step.label}
				</button>
			</li>
		{/each}
	</ol>
	<div class="progress">
		<span class="count">{wizard.progress}</span>
		<div class="segments" aria-hidden="true">
			{#each wizard.steps as step, index (step.screen)}
				<i class={{ on: index <= wizard.stepIndex }}></i>
			{/each}
		</div>
	</div>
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
	<Button
		label={wizard.started ? (wizard.stepIndex === 0 ? 'Change type' : 'Back') : 'Cancel'}
		icon={arrowBack}
		variant="text"
		onclick={back}
	/>
	<p class="hint" aria-live="polite">{wizard.blocker ?? ''}</p>
	<Button
		label={wizard.nextLabel}
		trailingIcon={wizard.isLastStep ? check : arrowForward}
		disabled={!!wizard.blocker}
		onclick={next}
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
	.steps {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.step {
		display: flex;
		align-items: center;
	}

	.step:not(:last-child)::after {
		content: '';
		width: 1.75rem;
		height: 2px;
		margin-inline: 0.375rem;
		background: var(--color-outline-variant);
	}

	.step.done:not(:last-child)::after {
		background: var(--color-primary);
	}

	.step button {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.25rem 0.875rem 0.25rem 0.25rem;
		border: 0;
		border-radius: 1.5rem;
		background: transparent;
		color: var(--color-text-muted);
		font-weight: 600;
		text-align: start;
		cursor: pointer;
	}

	.step button:hover:not(:disabled) {
		background: var(--color-primary-tint-subtle);
	}

	.step button:disabled {
		cursor: default;
	}

	.active button {
		background: var(--color-primary-container);
		color: var(--color-on-primary-container);
	}

	.dot {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		border: 1.5px solid var(--color-outline);
		border-radius: 50%;
		background: var(--color-surface-mid);
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		font-weight: 700;
	}

	.active .dot,
	.done .dot {
		border-color: var(--color-primary);
		background: var(--color-primary);
		color: var(--color-on-dark);
	}

	/* The compact progress replaces the stepper on small screens. */
	.progress {
		display: none;
	}

	.count {
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.segments {
		display: flex;
		gap: 0.375rem;
		padding-block: 0.25rem 0.75rem;
	}

	.segments i {
		flex: 1;
		height: 4px;
		border-radius: 2px;
		background: var(--color-outline-variant);
	}

	.segments i.on {
		background: var(--color-primary);
	}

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

	.hint {
		flex: 1;
		margin: 0;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	@media (width < 1100px) {
		.step:not(:last-child)::after {
			width: 1rem;
		}
	}

	@media (width < 720px) {
		.steps {
			display: none;
		}

		.progress {
			display: block;
			width: 100%;
		}

		h3 {
			font-size: 1.25rem;
			line-height: 1.625rem;
		}
	}
</style>
