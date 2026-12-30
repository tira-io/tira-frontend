<!--
	@component
	Tells organizers how to download the inputs and the truth of a dataset that is not public: a
	browser link can not send the API key, so the TIRA command line client downloads them.
-->
<script lang="ts">
	import Button from '../button/Button.svelte';
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import Modal from '../modal/Modal.svelte';

	let { datasetId, onclose }: { datasetId: string; onclose: () => void } = $props();

	const inputs = $derived(`tira-cli download --dataset ${datasetId}`);
	const truths = $derived(`${inputs} --truths`);
</script>

{#snippet footer()}
	<Button label="Done" variant="text" onclick={onclose} />
{/snippet}

{#snippet command(label: string, text: string)}
	<div class="command">
		<code>{text}</code>
		<LabelledCopyButton {label} value={text} dark />
	</div>
{/snippet}

<Modal title="Download {datasetId}" size="compact" {onclose} {footer}>
	<p>
		This dataset is not public, so please download it with the TIRA command line client, signed in
		as a user with access to it (<code>tira-cli login</code>).
	</p>
	<p>The inputs:</p>
	{@render command('command to download the inputs', inputs)}
	<p>The truth:</p>
	{@render command('command to download the truth', truths)}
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

	.command code {
		flex: 1;
		min-width: 0;
		font-size: 0.8125rem;
		overflow-wrap: anywhere;
	}
</style>
