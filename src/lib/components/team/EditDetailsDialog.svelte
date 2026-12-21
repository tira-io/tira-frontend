<!--
	@component
	Changes the name, description and paper of a software or upload group, like the old frontend's
	Edit dialog. IR tasks also say whether a software re-ranks other runs and whether its output can be
	re-ranked (`reRanking`); fields that cannot change (image, command) are not offered.
-->
<script lang="ts">
	import type { SubmissionDetails } from '#lib/data/model.ts';
	import Switch from '../form/Switch.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import TextField from '../form/TextField.svelte';
	import { check } from '../icons/icons.ts';
	import FormDialog from './FormDialog.svelte';
	import {
		trimDetails,
		validateDetails,
		type DetailsErrors,
		type ReRankingFlags
	} from './submissions.ts';

	let {
		title,
		details,
		reRanking,
		onclose,
		onsave
	}: {
		title: string;
		details: SubmissionDetails;
		/**
		 * IR tasks only. `reRanker` is left out for upload groups, which are never re-rankers; the old
		 * frontend offered it for Docker software only.
		 */
		reRanking?: ReRankingFlags;
		onclose: () => void;
		onsave: (details: SubmissionDetails & Partial<ReRankingFlags>) => Promise<void>;
	} = $props();

	// The form starts from the stored values; later changes of the props do not overwrite input.
	// svelte-ignore state_referenced_locally
	let name = $state(details.name);
	// svelte-ignore state_referenced_locally
	let description = $state(details.description);
	// svelte-ignore state_referenced_locally
	let paperUrl = $state(details.paperUrl);
	// svelte-ignore state_referenced_locally
	let reRanker = $state(reRanking?.reRanker ?? false);
	// svelte-ignore state_referenced_locally
	let reRankingInput = $state(reRanking?.reRankingInput ?? false);
	let errors: DetailsErrors = $state({});

	async function save() {
		const entered = { name, description, paperUrl };
		errors = validateDetails(entered);
		if (Object.keys(errors).length > 0) return;
		await onsave({
			...trimDetails(entered),
			...(reRanking
				? { reRankingInput, ...(reRanking.reRanker === undefined ? {} : { reRanker }) }
				: {})
		});
	}
</script>

<FormDialog {title} submitLabel="Save" submitIcon={check} {onclose} onsubmit={save}>
	<TextField label="Name" bind:value={name} error={errors.name} />
	<TextAreaField label="Description" bind:value={description} rows={4} />
	<TextField
		label="Paper"
		type="url"
		bind:value={paperUrl}
		error={errors.paperUrl}
		help="Link to the paper that describes the approach, if there is one."
	/>
	{#if reRanking}
		{#if reRanking.reRanker !== undefined}
			<Switch
				bind:checked={reRanker}
				label="The software re-ranks"
				description="It reads the run of another software and orders its results anew."
			/>
		{/if}
		<Switch
			bind:checked={reRankingInput}
			label="Others can re-rank the output"
			description="The output is a run file that re-rankers of the task can take as input."
		/>
	{/if}
</FormDialog>
