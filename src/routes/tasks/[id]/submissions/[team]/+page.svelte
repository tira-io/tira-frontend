<!--
	The team's Docker software on the task: each software with its runs (`?software=`), adding an
	image the team pushed, importing software from another task, and the team's registry.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { add, cloudDownload } from '#lib/components/icons/icons.ts';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import AddSoftwareDialog from '#lib/components/team/AddSoftwareDialog.svelte';
	import ImportDialog from '#lib/components/team/ImportDialog.svelte';
	import RegistryPanel from '#lib/components/team/RegistryPanel.svelte';
	import ByTeam from '#lib/components/team/ByTeam.svelte';
	import SoftwareSection from '#lib/components/team/SoftwareSection.svelte';
	import { TaskData } from '#lib/components/team/task-data.svelte.ts';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
	import type { ImportableSubmission, NewDockerSoftware } from '#lib/data/model.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const team = getTeamState();
	const route = '/tasks/[id]/submissions/[team]';
	const taskData = new TaskData(() => data);
	const accepted = team.accepts('docker');
	onMount(() => {
		void team.docker.ensure();
		void team.environment.ensure();
	});

	let dialog: 'add' | 'import' | undefined = $state();

	async function addSoftware(software: NewDockerSoftware) {
		const created = await team.act((service, submitter) =>
			service.addDockerSoftware(submitter, team.taskId, software)
		);
		dialog = undefined;
		notify.success({
			title: 'Software added',
			description: `${created.name} can now be run on the task's datasets.`
		});
		await team.docker.load();
		await goto(team.href(route, { software: created.id }), { reset: false });
	}

	async function importSoftware(submission: ImportableSubmission) {
		await team.act((service, submitter) =>
			service.importSubmission(submitter, team.taskId, submission)
		);
		dialog = undefined;
		notify.success({
			title: 'Software imported',
			description: `${submission.name} from ${submission.taskId} is now part of this task.`
		});
		await team.docker.load();
	}

	async function refreshImages() {
		const environment = await team.act((service, submitter) =>
			service.getDockerEnvironment(submitter, team.taskId, { refresh: true })
		);
		team.environment.update(() => environment);
	}
</script>

<div class="sections">
	<AdminSection
		title="Docker Submissions"
		description="Images your team pushed, which TIRA runs on the task's datasets. Each run is listed with its software."
		resource={team.docker}
	>
		{#snippet heading()}<ByTeam prefix="Docker Submissions" />{/snippet}
		{#snippet actions()}
			{#if accepted}
				<Button
					label="Import"
					icon={cloudDownload}
					variant="outlined"
					onclick={() => (dialog = 'import')}
				/>
				<Button label="Add software" icon={add} onclick={() => (dialog = 'add')} />
			{/if}
		{/snippet}
		<SoftwareSection
			kind="docker"
			{route}
			selectedId={page.url.searchParams.get('software')}
			datasets={taskData.datasets}
			reviewer={canAdministerTask(session.viewer, taskData.task)}
			admin={isPlatformAdmin(session.viewer)}
			taskName={taskData.task?.name ?? ''}
			organizer={taskData.task?.organizer}
		>
			{#snippet empty()}
				<p class="empty">
					{#if accepted}
						Your team has no Docker software on this task yet. Push an image to your registry
						(below), then add it as software, or submit with the Submit button and the TIRA client.
					{:else}
						This task does not accept Docker images. The Submit button shows what you can submit.
					{/if}
				</p>
			{/snippet}
		</SoftwareSection>
	</AdminSection>

	{#if accepted}
		<AdminSection
			title="Registry"
			description="Where your team pushes Docker images before adding them as software."
			resource={team.environment}
		>
			<RegistryPanel
				environment={team.environment.value}
				onrefresh={refreshImages}
				loadCredentials={() =>
					team.act((service, submitter) => service.getRegistryCredentials(submitter, team.taskId))}
			/>
		</AdminSection>
	{/if}
</div>

{#if dialog === 'add'}
	<AddSoftwareDialog
		images={team.environment.value?.images}
		software={team.docker.value?.software ?? []}
		onclose={() => (dialog = undefined)}
		onadd={addSoftware}
	/>
{:else if dialog === 'import'}
	<ImportDialog
		kind="docker"
		taskId={team.taskId}
		load={() => team.act((service, submitter) => service.listImportableSubmissions(submitter))}
		onclose={() => (dialog = undefined)}
		onimport={importSoftware}
	/>
{/if}

<style>
	.sections {
		display: flex;
		flex-direction: column;
		gap: 2.5rem;
	}

	.empty {
		margin: 0;
		color: var(--color-text-muted);
		line-height: 1.5rem;
	}
</style>
