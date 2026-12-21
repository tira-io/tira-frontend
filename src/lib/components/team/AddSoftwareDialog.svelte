<!--
	@component
	Registers an image the team pushed to its registry as Docker software, like the old "Add
	container" form: the image, the command it runs, earlier stages whose output it reads, and
	Hugging Face models to mount. Image and command cannot change later, for reproducibility.
-->
<script lang="ts">
	import type { DockerImage, NewDockerSoftware, TeamSoftwareEntry } from '#lib/data/model.ts';
	import CheckboxGroup from '../form/CheckboxGroup.svelte';
	import SelectField from '../form/SelectField.svelte';
	import TextField from '../form/TextField.svelte';
	import { add } from '../icons/icons.ts';
	import FormDialog from './FormDialog.svelte';
	import { parseModels, validateNewSoftware } from './submissions.ts';

	/** The choice of the image list that lets the user type an image instead. */
	const OTHER = '\u0000other';

	let {
		images,
		software,
		onclose,
		onadd
	}: {
		/** Images in the team's registry; `undefined` while loading. */
		images?: readonly DockerImage[];
		/** The team's software, which can be earlier stages of the new one. */
		software: readonly TeamSoftwareEntry[];
		onclose: () => void;
		onadd: (software: NewDockerSoftware) => Promise<void>;
	} = $props();

	let chosenImage = $state('');
	let typedImage = $state('');
	let command = $state('');
	let models = $state('');
	let inputs: string[] = $state([]);
	let errors: { image?: string; command?: string } = $state({});

	const imageOptions = $derived([
		...(images ?? []).map(({ name }) => ({ value: name, label: name })),
		{ value: OTHER, label: 'Another image…' }
	]);
	const typing = $derived(chosenImage === OTHER || (images !== undefined && images.length === 0));
	const image = $derived(typing ? typedImage : chosenImage);
	const inputOptions = $derived(software.map(({ id, name }) => ({ value: id, label: name })));

	function toggleInput(id: string) {
		inputs = inputs.includes(id) ? inputs.filter((input) => input !== id) : [...inputs, id];
	}

	async function addSoftware() {
		errors = validateNewSoftware({ image, command });
		if (Object.keys(errors).length > 0) return;
		const huggingFaceModels = parseModels(models);
		await onadd({
			image: image.trim(),
			command: command.trim(),
			inputSoftwareIds: inputs,
			...(huggingFaceModels.length > 0 ? { huggingFaceModels } : {})
		});
	}
</script>

<FormDialog
	title="Add Docker software"
	submitLabel="Add software"
	submitIcon={add}
	{onclose}
	onsubmit={addSoftware}
>
	<p class="intro">
		Push the image to your team's registry first (see Registry), then choose it here. Image and
		command cannot be changed later, so runs stay reproducible.
	</p>
	{#if images && images.length > 0}
		<SelectField
			label="Docker image"
			options={imageOptions}
			bind:value={chosenImage}
			placeholder="Choose an image"
			error={typing ? undefined : errors.image}
		/>
	{/if}
	{#if typing}
		<TextField
			label="Docker image"
			bind:value={typedImage}
			error={errors.image}
			help={images === undefined ? 'Your images are still loading.' : 'The full name with tag.'}
			monospace
		/>
	{/if}
	<TextField
		label="Command"
		bind:value={command}
		error={errors.command}
		help="E.g. mySoftware -i $inputDataset -o $outputDir. Available: $inputDataset, $inputRun, $outputDir, $dataServer, $token."
		monospace
	/>
	{#if software.length > 0}
		<CheckboxGroup
			label="Earlier stages (their output is mounted into the container)"
			options={inputOptions}
			checked={(id) => inputs.includes(id)}
			ontoggle={toggleInput}
		/>
	{/if}
	<TextField
		label="Hugging Face models"
		bind:value={models}
		help="Optional, separated by commas, e.g. org/model. Each must have been made available with the TIRA client."
		monospace
	/>
</FormDialog>

<style>
	.intro {
		margin: 0;
		color: var(--color-text-muted);
		line-height: 1.4rem;
	}
</style>
