<!--
	The team's code submissions on the task: software that a GitHub Action built from the team's
	repository, each with its runs (`?software=`), and creating that repository.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import CodeRepositoryForm from '#lib/components/team/CodeRepositoryForm.svelte';
	import SoftwareSection from '#lib/components/team/SoftwareSection.svelte';
	import { TaskData } from '#lib/components/team/task-data.svelte.ts';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
	import type { CodeRepository } from '#lib/data/model.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const team = getTeamState();
	const taskData = new TaskData(() => data);
	const accepted = team.accepts('code');
	onMount(() => {
		void team.code.ensure();
		void team.environment.ensure();
	});

	let repository: CodeRepository | undefined = $state();

	async function createRepository(options: { owner: string; allowPublicRepository: boolean }) {
		repository = await team.act((service, submitter) =>
			service.createCodeRepository(submitter, team.taskId, options)
		);
		notify.success({
			title: 'Repository created',
			description: 'Push your code to it to submit your software.'
		});
	}
</script>

<div class="sections">
	<AdminSection
		title="Code"
		description="Software built from your team's Git repository. Each run records the commit it was made with."
		resource={team.code}
	>
		<SoftwareSection
			kind="code"
			basePath={resolve('/tasks/[id]/submissions/code', { id: team.taskId })}
			selectedId={page.url.searchParams.get('software')}
			datasets={taskData.datasets}
			reviewer={canAdministerTask(session.viewer, taskData.task)}
			admin={isPlatformAdmin(session.viewer)}
		>
			{#snippet empty()}
				<p class="empty">
					{#if accepted}
						Your team has no code submissions on this task yet. Create your repository below, or use
						the Submit button for step-by-step instructions with the TIRA client.
					{:else}
						This task does not accept code submissions. The Submit button shows what you can submit.
					{/if}
				</p>
			{/snippet}
		</SoftwareSection>
	</AdminSection>

	{#if accepted}
		<AdminSection
			title="Repository"
			description="The Git repository your team pushes code to, built and submitted by a GitHub Action."
		>
			<CodeRepositoryForm {repository} oncreate={createRepository} />
		</AdminSection>
	{/if}
</div>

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
