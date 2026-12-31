<!--
	@component
	Changes what the team gave when it registered. The internal team name is the ID of the team and
	cannot change; the team name shown to others can.
-->
<script lang="ts">
	import type { TeamDetails } from '#lib/data/model.ts';
	import {
		asksForInstructor,
		EMPLOYMENT_OPTIONS,
		PARTICIPATION_OPTIONS,
		toRegistration,
		validateAnswers,
		type RegistrationAnswers
	} from '../registration/registration-form.ts';
	import SelectField from '../form/SelectField.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import TextField from '../form/TextField.svelte';
	import { check } from '../icons/icons.ts';
	import FormDialog from './FormDialog.svelte';

	let {
		details,
		onclose,
		onsave
	}: {
		details: TeamDetails;
		onclose: () => void;
		onsave: (details: Omit<TeamDetails, 'id'>) => Promise<void>;
	} = $props();

	// The form starts from the stored values; later changes of the props do not overwrite input.
	// svelte-ignore state_referenced_locally
	const answers: RegistrationAnswers = $state({ ...details, teamName: details.name });
	let attempted = $state(false);

	const errors = $derived(
		attempted ? validateAnswers(answers, { kind: 'free', suggestions: [] }) : {}
	);
	const choices = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

	async function save() {
		attempted = true;
		if (Object.keys(validateAnswers(answers, { kind: 'free', suggestions: [] })).length > 0) return;
		const { teamName, members, ...rest } = toRegistration(answers);
		await onsave({ name: teamName, members: members.join('\n'), ...rest });
	}
</script>

<FormDialog
	title="Edit registration"
	submitLabel="Save"
	submitIcon={check}
	compact={false}
	{onclose}
	onsubmit={save}
>
	<TextField
		label="Internal team name"
		value={details.id}
		readonly
		monospace
		help="The ID of your team. It cannot be changed."
	/>
	<TextField label="Team Name" bind:value={answers.teamName} error={errors.teamName} />
	<TextAreaField
		label="Further team members"
		bind:value={answers.members}
		help="One per line: full name, affiliation, country and email."
	/>
	<TextField label="Email" bind:value={answers.email} error={errors.email} />
	<TextField label="Affiliation" bind:value={answers.affiliation} error={errors.affiliation} />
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
	{#if asksForInstructor(answers)}
		<TextField label="Name of your supervisor" bind:value={answers.instructorName} />
		<TextField
			label="Email of your instructor"
			bind:value={answers.instructorEmail}
			error={errors.instructorEmail}
		/>
	{/if}
	<TextAreaField label="Do you have any other questions?" bind:value={answers.questions} />
</FormDialog>
