<!--
	@component
	Tells organizers that datasets are added with the TIRA command line client, not in the browser,
	with the command for the task and links to the documentation.
-->
<script lang="ts">
	import { DATASET_TUTORIAL_DOCS_URL, DATASET_UPLOAD_DOCS_URL } from '#lib/links.ts';
	import Button from '../button/Button.svelte';
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import Modal from '../modal/Modal.svelte';

	let { taskId, onclose }: { taskId: string; onclose: () => void } = $props();

	const dryRun = $derived(
		`tira-cli dataset-submission --path PATH-TO-YOUR-DATA --task ${taskId} --split train --dry-run`
	);
	const upload = $derived(dryRun.replace(' --dry-run', ''));
</script>

{#snippet footer()}
	<Button label="Done" variant="text" onclick={onclose} />
	<span class="spacer"></span>
	<Button label="Read the documentation" externalHref={DATASET_UPLOAD_DOCS_URL} />
{/snippet}

{#snippet command(label: string, text: string)}
	<div class="command">
		<code>{text}</code>
		<LabelledCopyButton {label} value={text} dark />
	</div>
{/snippet}

<Modal title="New dataset" size="compact" {onclose} {footer}>
	<p>
		Please add new datasets with the TIRA command line client. The client will verify that data
		formats, the baseline, and the evaluation work end-to-end before uploading the data to TIRA.
		Please look into the
		<a href={DATASET_TUTORIAL_DOCS_URL} rel="external noopener noreferrer" target="_blank">
			organizer tutorial
		</a>
		for more details.
	</p>
	<p>Before uploading your dataset, please use --dry-run to verify everything looks as expected:</p>
	{@render command('command to check the dataset', dryRun)}
	<p>Then, when everything looks good, remove the --dry-run to upload the dataset:</p>
	{@render command('command to upload the dataset', upload)}
</Modal>

<style>
	p {
		margin: 0.25rem 0 0.5rem;
		line-height: 1.5rem;
	}

	.command {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.625rem 0.75rem;
		border-radius: 0.75rem;
		background: #1f2128;
		color: #e8eaf1;
	}

	code {
		flex: 1;
		min-width: 0;
		font-size: 0.8125rem;
		overflow-wrap: anywhere;
	}

	.spacer {
		flex: 1;
	}
</style>
