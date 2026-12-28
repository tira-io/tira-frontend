<!--
	The tasks that admins deleted, collapsed under the task list. Only admins get it: the parent
	renders it for them alone, so nobody else loads or sees the list. An admin can restore a task.
-->
<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import Button from '#lib/components/button/Button.svelte';
	import Modal from '#lib/components/modal/Modal.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import type { AdminService } from '#lib/data/admin-service.ts';
	import type { DeletedTask } from '#lib/data/model.ts';
	import { describeFailure } from './failure.ts';

	interface Props {
		service: () => Promise<AdminService>;
	}

	let { service }: Props = $props();

	let tasks: DeletedTask[] | undefined = $state();
	let failure: string | undefined = $state();
	let restoring: DeletedTask | undefined = $state();
	let restoreBusy = $state(false);
	let restoreFailure: string | undefined = $state();

	async function load() {
		try {
			tasks = await (await service()).listDeletedTasks();
			failure = undefined;
		} catch (reason) {
			failure = describeFailure(reason);
		}
	}

	onMount(() => void load());

	async function confirmRestore() {
		if (!restoring) return;
		const task = restoring;
		restoreBusy = true;
		restoreFailure = undefined;
		try {
			await (await service()).restoreTask(task.id);
		} catch (reason) {
			restoreFailure = describeFailure(reason);
			return;
		} finally {
			restoreBusy = false;
		}
		restoring = undefined;
		notify.success({
			title: 'Task restored',
			description: `${task.name || task.originalId} is back as ${task.originalId}.`
		});
		await Promise.all([load(), invalidateAll()]);
	}
</script>

<details class="deleted">
	<summary>Deleted tasks{tasks ? ` (${tasks.length})` : ''}</summary>
	{#if failure}
		<p class="failure" role="alert">{failure}</p>
	{:else if !tasks}
		<p class="hint">Loading…</p>
	{:else if tasks.length === 0}
		<p class="hint">No task was deleted.</p>
	{:else}
		<table>
			<thead>
				<tr>
					<th>Task</th>
					<th>Original ID</th>
					<th>Host</th>
					<th class="count">Datasets</th>
					<th class="count">Runs</th>
					<th><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each tasks as task (task.id)}
					<tr>
						<td>{task.name || task.originalId}</td>
						<td><code>{task.originalId}</code></td>
						<td>{task.organizerName || '–'}</td>
						<td class="count">{task.datasetCount}</td>
						<td class="count">{task.runCount}</td>
						<td class="actions">
							<Button
								label="Restore"
								variant="text"
								onclick={() => {
									restoreFailure = undefined;
									restoring = task;
								}}
							/>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</details>

{#if restoring}
	{@const task = restoring}
	{#snippet footer()}
		<Button
			label="Cancel"
			variant="text"
			disabled={restoreBusy}
			onclick={() => (restoring = undefined)}
		/>
		<span class="spacer"></span>
		<Button label="Restore task" disabled={restoreBusy} onclick={confirmRestore} />
	{/snippet}
	<Modal title="Restore task" size="compact" onclose={() => (restoring = undefined)} {footer}>
		<p class="confirm">
			Restore <strong>{task.name || task.originalId}</strong> as <code>{task.originalId}</code>?
			Participants see it again. Datasets stay as they are: the ones that were deleted stay deleted.
		</p>
		{#if restoreFailure}<p class="failure" role="alert">{restoreFailure}</p>{/if}
	</Modal>
{/if}

<style>
	.deleted {
		max-width: var(--content-max-width);
		margin-block: 1.5rem;
	}

	summary {
		cursor: pointer;
		font-weight: 600;
		line-height: 2rem;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		padding: 0.5rem 0.75rem;
		border-bottom: 1px solid var(--color-surface-mid);
		text-align: left;
		overflow-wrap: anywhere;
	}

	th {
		color: var(--color-text-muted);
		font-weight: 600;
	}

	.count {
		text-align: right;
	}

	.actions {
		text-align: right;
		white-space: nowrap;
	}

	.hint {
		margin: 0.5rem 0;
		color: var(--color-text-muted);
	}

	.confirm {
		margin: 0.25rem 0 0.5rem;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.failure {
		margin: 0.5rem 0;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.spacer {
		flex: 1;
	}

	code {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
	}
</style>
