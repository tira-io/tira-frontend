<!--
	The team's upload groups on the task: the runs it uploaded, kept together per approach. Each group
	shows its details and runs (`?group=`); groups are described, deleted and imported from other tasks
	here, while new runs are uploaded with the Submit button.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { cloudDownload, deleteIcon } from '#lib/components/icons/icons.ts';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import TeamRunsPanel from '#lib/components/runs/TeamRunsPanel.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import ByTeam from '#lib/components/team/ByTeam.svelte';
	import FormDialog from '#lib/components/team/FormDialog.svelte';
	import ImportDialog from '#lib/components/team/ImportDialog.svelte';
	import SubmissionPicker from '#lib/components/team/SubmissionPicker.svelte';
	import { selectedOf } from '#lib/components/team/submissions.ts';
	import { TaskData } from '#lib/components/team/task-data.svelte.ts';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
	import UploadGroupCard from '#lib/components/team/UploadGroupCard.svelte';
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
	const accepted = team.accepts('runs');
	onMount(() => void team.uploads.ensure());

	const groups = $derived(team.uploads.value ?? []);
	const selected = $derived(selectedOf(groups, page.url.searchParams.get('group')));
	const href = (id?: string) => team.href('/tasks/[id]/submissions/[team]/uploads', { group: id });

	let dialog: 'delete' | 'import' | undefined = $state();

	async function save(group: UploadGroupDetails, details: SubmissionDetails) {
		// Without `metadata`, the answers to the upload form stay as they are.
		await team.act((service, submitter) =>
			service.updateUploadGroup(submitter, team.taskId, group.id, details)
		);
		team.uploads.update((rows) =>
			rows.map((row) => (row.id === group.id ? { ...row, name: details.name } : row))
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
	title="Run Uploads"
	description="Run files your team uploaded, one group per approach. Upload new runs with the Submit button."
	resource={team.uploads}
>
	{#snippet heading()}<ByTeam prefix="Run Uploads" />{/snippet}
	{#snippet actions()}
		{#if accepted}
			<Button
				label="Import"
				icon={cloudDownload}
				variant="outlined"
				onclick={() => (dialog = 'import')}
			/>
		{/if}
	{/snippet}
	{#if !team.uploads.value}
		<div class="placeholder" aria-busy="true">
			<span class="sr-only">Loading your upload groups…</span>
			<Skeleton width="16rem" height="2.25rem" block />
			<Skeleton width="60%" block />
		</div>
	{:else if !selected}
		<p class="muted">
			{#if accepted}
				Your team has not uploaded runs to this task yet. Use the Submit button to upload a run
				file.
			{:else}
				This task does not accept uploaded runs. The Submit button shows what you can submit.
			{/if}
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
		{#key group.id}
			<UploadGroupCard
				{group}
				load={() =>
					team.act((service, submitter) =>
						service.getUploadGroup(submitter, team.taskId, group.id)
					)}
				onsave={(details) => save(group, details)}
				ondelete={() => (dialog = 'delete')}
			/>
		{/key}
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

		{#if dialog === 'delete'}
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

	h3 {
		margin: 0;
		font-size: 1.125rem;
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
</style>
