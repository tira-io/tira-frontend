<!--
	@component
	Registers a team of the signed-in user for a task, like the old frontend's registration form:
	the team name (one of the organizers' names on a restricted task), contact and affiliation, the
	instructor for courses and theses, further members and questions. It loads what the task offers
	when it opens; a restricted task without free names is closed for registration.

	The registration is sent once per click and never repeated on its own; the backend's reason for
	a refusal (e.g. a taken name) is shown above the form. After a registration that created an
	invite link, the dialog shows it until the user closes it.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { RegistrationService } from '#lib/data/registration-service.ts';
	import type { RegistrationResult, TaskId } from '#lib/data/model.ts';
	import FormSection from '../admin/FormSection.svelte';
	import Button from '../button/Button.svelte';
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import SelectField from '../form/SelectField.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import TextField from '../form/TextField.svelte';
	import Icon from '../icons/Icon.svelte';
	import { checkCircle, groups, openInNew, refresh } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import {
		asksForInstructor,
		describeRegistrationFailure,
		EMPLOYMENT_OPTIONS,
		emptyAnswers,
		PARTICIPATION_OPTIONS,
		registrationMode,
		TEAM_NAME_MAX,
		toRegistration,
		validateAnswers,
		type RegistrationMode
	} from './registration-form.ts';

	let {
		taskId,
		taskName,
		organizer,
		service,
		onclose,
		onregistered
	}: {
		taskId: TaskId;
		taskName: string;
		/** Name of the task's organizer, to contact about a closed registration. */
		organizer?: string;
		/** Pass `getRegistrationService` from `#lib/data`. */
		service: () => Promise<RegistrationService>;
		onclose: () => void;
		/** The team is registered; called once, before the dialog shows the invite link or closes. */
		onregistered: (result: RegistrationResult) => void;
	} = $props();

	type Options =
		| { readonly kind: 'loading' }
		| { readonly kind: 'failed'; readonly message: string }
		| { readonly kind: 'ready'; readonly mode: RegistrationMode };

	let options = $state.raw<Options>({ kind: 'loading' });
	const answers = $state(emptyAnswers());
	/** Errors are shown once the user tried to register, then follow every change. */
	let attempted = $state(false);
	let busy = $state(false);
	let failure: string | undefined = $state();
	let registered: RegistrationResult | undefined = $state.raw();

	const mode = $derived(options.kind === 'ready' ? options.mode : undefined);
	const errors = $derived(attempted && mode ? validateAnswers(answers, mode) : {});
	const instructor = $derived(asksForInstructor(answers));
	const canRegister = $derived(!!mode && mode.kind !== 'closed' && !busy);

	const choices = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

	async function loadOptions() {
		options = { kind: 'loading' };
		try {
			const loaded = await (await service()).getRegistrationOptions(taskId);
			options = { kind: 'ready', mode: registrationMode(loaded) };
		} catch (reason) {
			options = { kind: 'failed', message: describeRegistrationFailure(reason) };
		}
	}
	onMount(() => void loadOptions());

	async function register() {
		if (!mode || busy) return;
		attempted = true;
		failure = undefined;
		if (Object.keys(validateAnswers(answers, mode)).length > 0) return;
		busy = true;
		try {
			const result = await (await service()).registerTeam(taskId, toRegistration(answers));
			onregistered(result);
			if (result.inviteUrl) registered = result;
			else onclose();
		} catch (reason) {
			failure = describeRegistrationFailure(reason);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet footer()}
	{#if registered}
		<span class="spacer"></span>
		<Button label="Done" onclick={onclose} />
	{:else}
		<Button label="Cancel" variant="text" disabled={busy} onclick={onclose} />
		<span class="spacer"></span>
		<Button
			label={busy ? 'Registering…' : 'Register team'}
			icon={groups}
			disabled={!canRegister}
			onclick={register}
		/>
	{/if}
{/snippet}

<Modal title="Register for {taskName}" {onclose} {footer} size="compact">
	{#if registered}
		<div class="done" role="status">
			<Icon path={checkCircle} size={28} />
			<p>
				You are registered as team <strong>{registered.teamId}</strong> and can submit now.
			</p>
		</div>
		{#if registered.inviteUrl}
			<p class="lead">Send this link to your team members, so they can join the team:</p>
			<p class="invite">
				<code>{registered.inviteUrl}</code>
				<LabelledCopyButton label="invite link" value={registered.inviteUrl} />
			</p>
		{/if}
		{#if registered.teamUrl}
			<a
				class="external"
				href={registered.teamUrl}
				target="_blank"
				rel="external noopener noreferrer"
			>
				<Icon path={openInNew} size={18} />Page of your team
			</a>
		{/if}
	{:else if options.kind === 'loading'}
		<div class="loading" aria-busy="true">
			<span class="sr-only" role="status">Loading the registration form…</span>
			{#each { length: 4 }, index (index)}<Skeleton height="3rem" block />{/each}
		</div>
	{:else if options.kind === 'failed'}
		<div class="failure" role="alert">
			<p>{options.message}</p>
			<Button label="Try again" icon={refresh} variant="outlined" onclick={loadOptions} />
		</div>
	{:else if options.mode.kind === 'closed'}
		<p class="lead" role="status">
			Registration for this task is not possible right now: it may not be open yet, or already be
			closed. Please contact the organizers{organizer ? ` (${organizer})` : ''} to open it.
		</p>
	{:else}
		{#if failure}<p class="failure" role="alert">{failure}</p>{/if}
		<div class="stack">
			<FormSection title="Team">
				{#if options.mode.kind === 'pick'}
					<SelectField
						label="Team name"
						options={choices(options.mode.teamNames)}
						placeholder="Choose your team"
						bind:value={answers.teamName}
						error={errors.teamName}
						help="The organizers listed the teams that can register."
					/>
				{:else}
					<TextField
						label="Team name"
						bind:value={answers.teamName}
						error={errors.teamName}
						help="3 to {TEAM_NAME_MAX} characters. It becomes your team’s ID in lower case, e.g. “My Team” becomes my-team."
					/>
					{#if options.mode.suggestions.length > 0}
						<div class="suggestions">
							<span>Free names:</span>
							{#each options.mode.suggestions as name (name)}
								<button type="button" onclick={() => (answers.teamName = name)}>{name}</button>
							{/each}
						</div>
					{/if}
				{/if}
				<TextAreaField
					label="Further team members"
					bind:value={answers.members}
					help="Members other than you, one per line: full name, affiliation, country and email."
				/>
			</FormSection>
			<FormSection title="About you">
				<TextField label="Email" bind:value={answers.email} error={errors.email} />
				<TextField
					label="Affiliation"
					bind:value={answers.affiliation}
					error={errors.affiliation}
				/>
				<TextField label="Country" bind:value={answers.country} error={errors.country} />
				<SelectField
					label="I am"
					options={choices(EMPLOYMENT_OPTIONS)}
					placeholder="Not stated"
					bind:value={answers.employment}
				/>
				<SelectField
					label="I participate for"
					options={choices(PARTICIPATION_OPTIONS)}
					placeholder="Not stated"
					bind:value={answers.participation}
				/>
				{#if instructor}
					<TextField label="Name of your supervisor" bind:value={answers.instructorName} />
					<TextField
						label="Email of your instructor"
						bind:value={answers.instructorEmail}
						error={errors.instructorEmail}
					/>
				{/if}
			</FormSection>
			<TextAreaField label="Do you have any other questions?" bind:value={answers.questions} />
		</div>
	{/if}
</Modal>

<style>
	.stack,
	.loading {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.lead {
		margin: 0 0 0.75rem;
		line-height: 1.5rem;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin: 0 0 1rem;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.failure p {
		flex: 1;
		margin: 0;
	}

	.suggestions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.suggestions button {
		padding: 0.125rem 0.625rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: none;
		color: var(--color-text);
		font: inherit;
		cursor: pointer;
	}

	.suggestions button:hover {
		background: var(--color-primary-tint);
	}

	.done {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1rem;
		color: var(--color-primary);
	}

	.done p {
		margin: 0;
		color: var(--color-text);
	}

	.invite {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin: 0;
	}

	.invite code {
		overflow-wrap: anywhere;
	}

	.external {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		margin-top: 0.75rem;
		font-weight: 600;
	}

	.spacer {
		flex: 1;
	}
</style>
