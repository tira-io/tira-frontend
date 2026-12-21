<!--
	@component
	How a run was made and how to reproduce and cite it: its description, commands to copy and the
	BibTeX entry. Says so when the details are not available to the viewer (e.g. an unpublished run
	of another team).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { RunService } from '#lib/data/run-service.ts';
	import type { RunDetails, RunRef, TaskId } from '#lib/data/model.ts';
	import { isSignedOut } from '../admin/failure.ts';
	import { Resource } from '../admin/resource.svelte.ts';
	import Button from '../button/Button.svelte';
	import CopyButton from '../files/CopyButton.svelte';
	import { refresh } from '../icons/icons.ts';
	import Modal from '../modal/Modal.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { commandLabel } from './reproduce.ts';

	let {
		taskId,
		run,
		service,
		onsignedout,
		onclose
	}: {
		taskId: TaskId;
		run: Pick<RunRef, 'team' | 'runId'>;
		/** Pass `getRunService` from `#lib/data`. */
		service: () => Promise<RunService>;
		onsignedout?: () => void;
		onclose: () => void;
	} = $props();

	const details = new Resource<RunDetails | undefined>(
		async () => (await service()).getRunDetails(taskId, run),
		(reason) => {
			if (isSignedOut(reason)) onsignedout?.();
		}
	);
	onMount(() => void details.load());
</script>

<Modal title="How to reproduce run {run.runId}" {onclose}>
	{#if details.status.kind === 'failed'}
		<div class="failure" role="alert">
			<p>{details.status.message}</p>
			<Button
				label="Try again"
				icon={refresh}
				variant="outlined"
				onclick={() => void details.load()}
			/>
		</div>
	{:else if details.status.kind !== 'ready'}
		<div class="stack" aria-busy="true">
			<span class="sr-only">Loading…</span>
			<Skeleton width="60%" block />
			<Skeleton height="4rem" block />
		</div>
	{:else if !details.status.value}
		<p class="muted">
			The details of this run are not available to you. They are shown for published runs, and to
			the team and the organizers.
		</p>
	{:else}
		{@const value = details.status.value}
		<div class="stack">
			<p class="muted">Run <code>{run.runId}</code> of {run.team}.</p>
			{#if value.description}<p class="description">{value.description}</p>{/if}
			{#each value.commands as command (command.id)}
				<section>
					<h3>{commandLabel(command.id)}</h3>
					<div class="code">
						<pre>{command.command}</pre>
						<CopyButton value={command.command} label="command: {commandLabel(command.id)}" />
					</div>
				</section>
			{:else}
				<p class="muted">There is no command to reproduce this run.</p>
			{/each}
			{#if value.bibtex}
				<section>
					<h3>Cite</h3>
					<div class="code">
						<pre>{value.bibtex}</pre>
						<CopyButton value={value.bibtex} label="BibTeX" />
					</div>
				</section>
			{/if}
		</div>
	{/if}
</Modal>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		max-width: 56rem;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}

	h3 {
		margin: 0;
		font-size: 0.9375rem;
	}

	p {
		margin: 0;
	}

	.muted {
		color: var(--color-text-muted);
	}

	.description {
		white-space: pre-wrap;
	}

	.code {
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
