<!--
	The team's code submissions on the task: software that a GitHub Action built from the team's
	repository, each with its runs (`?software=`).
-->
<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import ByTeam from '#lib/components/team/ByTeam.svelte';
	import SoftwareSection from '#lib/components/team/SoftwareSection.svelte';
	import { TaskData } from '#lib/components/team/task-data.svelte.ts';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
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
</script>

<div class="sections">
	<AdminSection title="Code Submissions" resource={team.code}>
		{#snippet heading()}<ByTeam prefix="Code Submissions" />{/snippet}
		<SoftwareSection
			kind="code"
			route="/tasks/[id]/submissions/[team]/code"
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
						Your team has no code submissions on this task yet. Use the Submit button for
						step-by-step instructions with the TIRA client.
					{:else}
						This task does not accept code submissions. The Submit button shows what you can submit.
					{/if}
				</p>
			{/snippet}
		</SoftwareSection>
	</AdminSection>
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
