<!--
	@component
	The `ir_metadata` documents of a run: an overview of the top-level fields and the text as it was
	uploaded. With several documents, the viewer picks one.
-->
<script lang="ts">
	import type { RunService } from '#lib/data/run-service.ts';
	import type { RunMetadata, RunRef, TaskId } from '#lib/data/model.ts';
	import { describeFailure, isSignedOut } from '../admin/failure.ts';
	import Button from '../button/Button.svelte';
	import CopyButton from '../files/CopyButton.svelte';
	import SegmentedControl from '../form/SegmentedControl.svelte';
	import { refresh } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { metadataEntries } from './reproduce.ts';

	let {
		taskId,
		run,
		names,
		service,
		onsignedout,
		onclose
	}: {
		taskId: TaskId;
		run: RunRef;
		/** `TeamRun.metadataNames`; at least one. */
		names: readonly string[];
		/** Pass `getRunService` from `#lib/data`. */
		service: () => Promise<RunService>;
		onsignedout?: () => void;
		onclose: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let name = $state(names[0] ?? '');
	type Status =
		| { kind: 'loading' }
		| { kind: 'ready'; metadata: RunMetadata | undefined }
		| { kind: 'failed'; message: string };
	let status: Status = $state({ kind: 'loading' });
	let attempt = $state(0);

	$effect(() => {
		const requested = name;
		void attempt;
		let current = true;
		status = { kind: 'loading' };
		service()
			.then((s) => s.getRunMetadata(taskId, run, requested))
			.then(
				(metadata) => {
					if (current) status = { kind: 'ready', metadata };
				},
				(reason: unknown) => {
					if (!current) return;
					status = { kind: 'failed', message: describeFailure(reason) };
					if (isSignedOut(reason)) onsignedout?.();
				}
			);
		return () => (current = false);
	});
</script>

<Modal title="Metadata of run {run.runId}" {onclose}>
	{#snippet heading()}
		{#if names.length > 1}
			<SegmentedControl
				label="Metadata document"
				options={names.map((value) => ({ value, label: value }))}
				bind:value={name}
			/>
		{/if}
	{/snippet}
	{#if status.kind === 'failed'}
		<div class="failure" role="alert">
			<p>{status.message}</p>
			<Button label="Try again" icon={refresh} variant="outlined" onclick={() => attempt++} />
		</div>
	{:else if status.kind === 'loading'}
		<div class="stack" aria-busy="true">
			<span class="sr-only">Loading…</span>
			<Skeleton width="40%" block />
			<Skeleton height="10rem" block />
		</div>
	{:else if !status.metadata}
		<p class="muted">The run has no metadata document <code>{name}</code>.</p>
	{:else}
		{@const entries = metadataEntries(status.metadata.fields)}
		<div class="stack">
			{#if entries.length > 0}
				<dl>
					{#each entries as [field, value] (field)}
						<div>
							<dt>{field}</dt>
							<dd>{value}</dd>
						</div>
					{/each}
				</dl>
			{/if}
			<div class="raw">
				<pre aria-label="{name} as uploaded">{status.metadata.raw}</pre>
				<CopyButton value={status.metadata.raw} label={name} />
			</div>
		</div>
	{/if}
</Modal>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	p {
		margin: 0;
	}

	.muted {
		color: var(--color-text-muted);
	}

	dl {
		display: grid;
		gap: 0.375rem;
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 12rem minmax(0, 1fr);
		gap: 0.75rem;
	}

	dt {
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}

	dd {
		margin: 0;
		font-family: ui-monospace, monospace;
		font-size: 0.8125rem;
		overflow-wrap: anywhere;
	}

	.raw {
		display: flex;
		align-items: flex-start;
		gap: 0.25rem;
		padding: 0.25rem 0.25rem 0.25rem 1rem;
		border-radius: 0.5rem;
		background: var(--color-surface-low);
	}

	pre {
		flex: 1;
		min-width: 0;
		max-height: 32rem;
		overflow: auto;
		margin: 0;
		padding-block: 0.5rem;
		font-family: ui-monospace, monospace;
		font-size: 0.8125rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border-radius: 1rem;
		background: var(--color-error-container);
		color: var(--color-error);
	}

	.failure p {
		flex: 1;
	}
</style>
