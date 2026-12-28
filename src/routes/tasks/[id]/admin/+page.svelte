<!-- Task settings: what the task is and how teams take part, at a glance, with the form to edit it. -->
<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { getAdminState } from '#lib/components/admin/admin-state.svelte.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import { describeFailure } from '#lib/components/admin/failure.ts';
	import { ADVANCED_LABELS } from '#lib/components/admin/task-form.svelte.ts';
	import TaskForm from '#lib/components/admin/TaskForm.svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { deleteIcon, edit } from '#lib/components/icons/icons.ts';
	import Modal from '#lib/components/modal/Modal.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { varyingWidth } from '#lib/components/skeleton/skeleton.ts';
	import { DataSourceError } from '#lib/data/errors.ts';
	import { ADVANCED_TASK_SETTINGS, type TaskSettings } from '#lib/data/model.ts';

	const admin = getAdminState();
	onMount(() => void admin.settings.ensure());

	let editing = $state(false);
	let confirmingDelete = $state(false);
	let deleteBusy = $state(false);
	let deleteFailure: string | undefined = $state();

	const settings = $derived(admin.settings.value);

	async function confirmDelete() {
		const task = settings;
		if (!task) return;
		deleteBusy = true;
		deleteFailure = undefined;
		try {
			await admin.act((service) => service.deleteTask(task.id));
		} catch (reason) {
			deleteFailure = describeDeleteFailure(reason);
			return;
		} finally {
			deleteBusy = false;
		}
		confirmingDelete = false;
		notify.success({
			title: 'Task deleted',
			description: `${task.name} is hidden. An administrator can restore it.`
		});
		await invalidateAll();
		await goto(resolve('/tasks'));
	}

	/** The backend's reason (e.g. datasets that are not deleted yet) is what the admin has to act on. */
	function describeDeleteFailure(reason: unknown): string {
		if (reason instanceof DataSourceError && reason.kind === 'server') {
			return `The task was not deleted. ${reason.message}`;
		}
		return describeFailure(reason);
	}

	async function save(next: TaskSettings) {
		await admin.act((service) => service.updateTask(next));
		editing = false;
		notify.success({ title: 'Task saved', description: `${next.name} has the new settings.` });
		void admin.settings.load();
		// The header above shows the name and description from the public data.
		await invalidateAll();
	}

	function describeKind(task: TaskSettings): string {
		const kind = task.type === 'ir' ? 'Information retrieval' : 'Standard';
		return task.featured ? `${kind}, featured in the task list` : kind;
	}

	function describeRegistration(task: TaskSettings): string {
		if (task.restrictGroups) return 'Only the teams listed below can register.';
		if (task.requireRegistration) return 'Teams register before they submit.';
		return 'Anyone signed in can submit, without registering.';
	}

	function describeAdvancedSettings(task: TaskSettings): string {
		const keys = ADVANCED_TASK_SETTINGS.filter((key) => task.advanced[key] !== undefined);
		return keys.length > 0 ? keys.map((key) => ADVANCED_LABELS[key]).join(', ') : 'None';
	}
</script>

{#snippet none(text = 'None')}
	<span class="none">{text}</span>
{/snippet}

<AdminSection
	title="Task settings"
	description="What participants see about the task, and how they take part."
	resource={admin.settings}
>
	{#snippet actions()}
		<Button label="Edit task" icon={edit} disabled={!settings} onclick={() => (editing = true)} />
	{/snippet}

	{#if settings}
		<dl class="settings">
			<div>
				<dt>Name</dt>
				<dd>{settings.name}</dd>
			</div>
			<div>
				<dt>ID</dt>
				<dd><code>{settings.id}</code></dd>
			</div>
			<div>
				<dt>Organizer</dt>
				<dd>{settings.organizerId ?? 'None'}</dd>
			</div>
			<div>
				<dt>Website</dt>
				<dd>
					{#if settings.website}
						<a href={settings.website} target="_blank" rel="external noopener noreferrer">
							{settings.website}
						</a>
					{:else}
						{@render none()}
					{/if}
				</dd>
			</div>
			<div>
				<dt>Kind</dt>
				<dd>{describeKind(settings)}</dd>
			</div>
			<div>
				<dt>Description</dt>
				<dd class="description">{settings.description || 'None'}</dd>
			</div>
			<div>
				<dt>Registration</dt>
				<dd>
					{describeRegistration(settings)}
					{#if settings.requireGroups}Participants submit as a team.{/if}
				</dd>
			</div>
			{#if settings.restrictGroups}
				<div>
					<dt>Allowed teams</dt>
					<dd>
						{#if settings.allowedTeams.length > 0}
							<ul class="teams">
								{#each settings.allowedTeams as team (team)}<li>{team}</li>{/each}
							</ul>
						{:else}
							{@render none('None yet')}
						{/if}
					</dd>
				</div>
			{/if}
			<div>
				<dt>Uploads</dt>
				<dd>
					{settings.hideCliUpload
						? 'Only through the website.'
						: 'Through the website and the TIRA client.'}
					{settings.allowNetworkAccessOnRequest
						? 'Software may ask for network access.'
						: 'Software runs without network access.'}
				</dd>
			</div>
			<div>
				<dt>Example command</dt>
				<dd>
					{#if settings.helpCommand}
						<code class="block">{settings.helpCommand}</code>
					{:else}
						{@render none()}
					{/if}
				</dd>
			</div>
			{#if settings.type === 'ir'}
				<div>
					<dt>Re-ranking image</dt>
					<dd>
						{#if settings.irReranking.image}
							<code>{settings.irReranking.image}</code>
						{:else}
							{@render none()}
						{/if}
					</dd>
				</div>
			{/if}
			<div>
				<dt>Advanced settings</dt>
				<dd>{describeAdvancedSettings(settings)}</dd>
			</div>
		</dl>
	{:else}
		<dl class="settings" aria-busy="true">
			<span class="sr-only">Loading…</span>
			{#each { length: 7 }, index (index)}
				<div aria-hidden="true">
					<dt><Skeleton width="6rem" /></dt>
					<dd><Skeleton width={varyingWidth(index, 30, 80)} /></dd>
				</div>
			{/each}
		</dl>
	{/if}
</AdminSection>

{#if editing && settings}
	<TaskForm
		task={settings}
		teams={admin.teams.value?.map((row) => row.team)}
		canFeature={admin.platformAdmin}
		onclose={() => (editing = false)}
		onsubmit={save}
	/>
{/if}

{#if admin.platformAdmin && settings}
	<AdminSection
		title="Danger zone"
		description="Deleting a task hides it from everyone but the admins. An admin can restore it."
	>
		<div class="danger">
			<p>
				Delete <strong>{settings.name}</strong>. Participants no longer see it and cannot register
				or submit. Runs and evaluations stay in TIRA. All datasets of the task must be deleted
				first.
			</p>
			<Button
				label="Delete task"
				icon={deleteIcon}
				variant="danger"
				onclick={() => {
					deleteFailure = undefined;
					confirmingDelete = true;
				}}
			/>
		</div>
	</AdminSection>
{/if}

{#if confirmingDelete && settings}
	{#snippet footer()}
		<Button
			label="Cancel"
			variant="text"
			disabled={deleteBusy}
			onclick={() => (confirmingDelete = false)}
		/>
		<span class="spacer"></span>
		<Button
			label="Delete task"
			icon={deleteIcon}
			variant="danger"
			disabled={deleteBusy}
			onclick={confirmDelete}
		/>
	{/snippet}
	<Modal title="Delete task" size="compact" onclose={() => (confirmingDelete = false)} {footer}>
		<p class="confirm">
			Delete <strong>{settings.name}</strong>? Participants no longer see it and cannot register or
			submit. Runs and evaluations stay in TIRA. All datasets of the task must be deleted first. An
			administrator can restore it.
		</p>
		{#if deleteFailure}
			<p class="failure" role="alert">{deleteFailure}</p>
			<p class="confirm">
				<a href={resolve('/tasks/[id]/admin/datasets', { id: admin.taskId })}>Go to the datasets</a>
			</p>
		{/if}
	</Modal>
{/if}

<style>
	.settings {
		margin: 0;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	.settings > div {
		display: grid;
		grid-template-columns: 11rem minmax(0, 1fr);
		gap: 0.25rem 1.5rem;
		padding: 0.875rem 1.25rem;
		border-bottom: 1px solid var(--color-surface-mid);
	}

	.settings > div:last-child {
		border-bottom: 0;
	}

	dt {
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.5rem;
	}

	dd {
		margin: 0;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.description {
		max-width: 65ch;
		white-space: pre-line;
	}

	code {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 0.875rem;
	}

	code.block {
		display: block;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		background: var(--color-surface-low);
		white-space: pre-wrap;
	}

	.none {
		color: var(--color-text-muted);
	}

	.danger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1.5rem;
		padding: 0.875rem 1.25rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	.danger p {
		margin: 0;
		max-width: 65ch;
		line-height: 1.5rem;
	}

	.confirm {
		margin: 0.25rem 0 0.5rem;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.failure {
		margin: 0;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.spacer {
		flex: 1;
	}

	.teams {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.teams li {
		padding: 0 0.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 0.375rem;
		font-size: 0.8125rem;
	}

	@media (width < 760px) {
		.settings > div {
			grid-template-columns: minmax(0, 1fr);
			padding: 0.75rem 1rem;
		}
	}
</style>
