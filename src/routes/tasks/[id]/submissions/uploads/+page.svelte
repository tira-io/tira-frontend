<!--
	The team's upload groups on the task: the runs it uploaded, kept together per approach. Each group
	shows its details and runs (`?group=`); groups are described, deleted and imported from other tasks
	here, while new runs are uploaded with the Submit button.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { cloudDownload, deleteIcon, edit } from '#lib/components/icons/icons.ts';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import TeamRunsPanel from '#lib/components/runs/TeamRunsPanel.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import EditDetailsDialog from '#lib/components/team/EditDetailsDialog.svelte';
	import FormDialog from '#lib/components/team/FormDialog.svelte';
	import ImportDialog from '#lib/components/team/ImportDialog.svelte';
	import SubmissionPicker from '#lib/components/team/SubmissionPicker.svelte';
	import { selectedOf } from '#lib/components/team/submissions.ts';
	import { TaskData } from '#lib/components/team/task-data.svelte.ts';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
	import type {
		ImportableSubmission,
		SubmissionDetails,
		UploadGroupDetails
	} from '#lib/data/model.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const team = getTeamState();
	const taskData = new TaskData(() => data);
	onMount(() => void team.uploads.ensure());

	const basePath = $derived(resolve('/tasks/[id]/submissions/uploads', { id: team.taskId }));
	const groups = $derived(team.uploads.value ?? []);
	const selected = $derived(selectedOf(groups, page.url.searchParams.get('group')));
	const href = (id?: string) => team.href(basePath, { group: id });

	let dialog: 'edit' | 'delete' | 'import' | undefined = $state();

	async function save(group: UploadGroupDetails, details: SubmissionDetails) {
		// Without `metadata`, the answers to the upload form stay as they are.
		await team.act((service, submitter) =>
			service.updateUploadGroup(submitter, team.taskId, group.id, details)
		);
		dialog = undefined;
		team.uploads.update((rows) =>
			rows.map((row) =>
				row.id === group.id
					? {
							...row,
							name: details.name,
							description: details.description || undefined,
							paperUrl: details.paperUrl || undefined
						}
					: row
			)
		);
		notify.success({
			title: 'Upload group saved',
			description: `${details.name} has the new details.`
		});
		void team.uploads.load();
	}

	async function remove(group: UploadGroupDetails) {
		await team.act((service, submitter) =>
			service.deleteUploadGroup(submitter, team.taskId, group.id)
		);
		dialog = undefined;
		team.uploads.update((rows) => rows.filter((row) => row.id !== group.id));
		notify.success({
			title: 'Upload group deleted',
			description: `${group.name} is gone; its runs stay in TIRA.`
		});
		await goto(href(), { reset: false });
	}

	async function importGroup(submission: ImportableSubmission) {
		await team.act((service, submitter) =>
			service.importSubmission(submitter, team.taskId, submission)
		);
		dialog = undefined;
		notify.success({
			title: 'Upload group imported',
			description: `${submission.name} from ${submission.taskId} is now part of this task.`
		});
		await team.uploads.load();
	}
</script>

<AdminSection
	title="Run uploads"
	description="Run files your team uploaded, one group per approach. Upload new runs with the Submit button."
	resource={team.uploads}
>
	{#snippet actions()}
		<Button
			label="Import"
			icon={cloudDownload}
			variant="outlined"
			onclick={() => (dialog = 'import')}
		/>
	{/snippet}
	{#if !team.uploads.value}
		<div class="placeholder" aria-busy="true">
			<span class="sr-only">Loading your upload groups…</span>
			<Skeleton width="16rem" height="2.25rem" block />
			<Skeleton width="60%" block />
		</div>
	{:else if !selected}
		<p class="muted">
			Your team has not uploaded runs to this task yet. Use the Submit button to upload a run file.
		</p>
	{:else}
		{@const group = selected}
		<SubmissionPicker
			label="Your upload groups"
			items={groups.map(({ id, name, imported }) => ({
				id,
				name,
				note: imported ? 'imported' : undefined
			}))}
			selectedId={group.id}
			href={(id) => href(id)}
		/>
		<article class="group" aria-labelledby="group-name">
			<header>
				<h3 id="group-name">{group.name || group.id}</h3>
				<div class="actions">
					<Button label="Edit" icon={edit} variant="outlined" onclick={() => (dialog = 'edit')} />
					<Button
						label="Delete"
						icon={deleteIcon}
						variant="outlined"
						onclick={() => (dialog = 'delete')}
					/>
				</div>
			</header>
			{#if group.description}<p class="description">{group.description}</p>{/if}
			<dl>
				{#if group.paperUrl}
					<div>
						<dt>Paper</dt>
						<dd>
							<a href={group.paperUrl} rel="external noopener noreferrer" target="_blank"
								>{group.paperUrl}</a
							>
						</dd>
					</div>
				{/if}
				<div>
					<dt>Uploaded files</dt>
					<dd>
						{#if group.renameTo}Renamed to <code>{group.renameTo}</code>{:else}Named as the
							organizers ask{/if}
					</dd>
				</div>
				{#if group.imported}
					<div>
						<dt>Origin</dt>
						<dd>Imported from another task</dd>
					</div>
				{/if}
			</dl>
		</article>
		<section class="runs" aria-labelledby="runs-heading">
			<h3 id="runs-heading">Runs of {group.name || group.id}</h3>
			{#key group.id}
				<TeamRunsPanel
					taskId={team.taskId}
					team={team.team}
					selection={{ kind: 'upload-group', groupId: group.id }}
					service={() => team.runService()}
					datasets={taskData.datasets}
					reviewer={canAdministerTask(session.viewer, taskData.task)}
					admin={isPlatformAdmin(session.viewer)}
				/>
			{/key}
		</section>

		{#if dialog === 'edit'}
			<EditDetailsDialog
				title="Edit {group.name || group.id}"
				details={{
					name: group.name,
					description: group.description ?? '',
					paperUrl: group.paperUrl ?? ''
				}}
				onclose={() => (dialog = undefined)}
				onsave={(details) => save(group, details)}
			/>
		{:else if dialog === 'delete'}
			<FormDialog
				title="Delete upload group"
				submitLabel="Delete group"
				submitIcon={deleteIcon}
				danger
				compact
				onclose={() => (dialog = undefined)}
				onsubmit={() => remove(group)}
			>
				<p class="confirm">
					Delete <strong>{group.name || group.id}</strong>? It is removed from your list. Its runs
					and their evaluations stay in TIRA.
				</p>
			</FormDialog>
		{/if}
	{/if}
</AdminSection>

{#if dialog === 'import'}
	<ImportDialog
		kind="upload"
		taskId={team.taskId}
		load={() => team.act((service, submitter) => service.listImportableSubmissions(submitter))}
		onclose={() => (dialog = undefined)}
		onimport={importGroup}
	/>
{/if}

<style>
	.placeholder {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.muted {
		margin: 0;
		color: var(--color-text-muted);
		line-height: 1.5rem;
	}

	.group {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 1.25rem 1.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	h3 {
		margin: 0;
		font-size: 1.125rem;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.description {
		margin: 0;
		line-height: 1.5rem;
		white-space: pre-line;
	}

	dl {
		display: grid;
		gap: 0.5rem;
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 11rem minmax(0, 1fr);
		gap: 1rem;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.runs {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.confirm {
		margin: 0;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	@media (width < 600px) {
		dl div {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
	}
</style>
