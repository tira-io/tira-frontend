<!--
	@component
	The Submissions area of a task for one of the viewer's teams: the section navigation, a choice
	of the team for users with several, and the page of the current section. It owns the area's data
	(`TeamState`) and hands it to the pages through context, so moving between sections keeps what
	was loaded. The owner creates it again for another task, team or viewer.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { RouteId } from '$app/types';
	import { onMount, type Snippet } from 'svelte';
	import type { RunService } from '#lib/data/run-service.ts';
	import type { SoftwareService } from '#lib/data/software-service.ts';
	import type { Submitter } from '#lib/data/submission-service.ts';
	import type { SubmissionChannel, TaskId, TeamId } from '#lib/data/model.ts';
	import AdminNav, { type AdminNavItem } from '../admin/AdminNav.svelte';
	import CompactSelect from '../form/CompactSelect.svelte';
	import { code, docker, folderUpload, schedule } from '../icons/icons.ts';
	import { SECTION_OF_CHANNEL } from './sections.ts';
	import { setTeamState, TeamState } from './team-state.svelte.ts';
	import { teamHref } from './team-url.ts';

	type TeamRoute = Extract<RouteId, `/tasks/[id]/submissions${string}`>;

	let {
		taskId,
		submitter,
		teamIds,
		channels,
		software,
		runs,
		onsignedout,
		children
	}: {
		taskId: TaskId;
		submitter: Submitter;
		/** All teams of the viewer on the task; with several, the area offers to switch. */
		teamIds: readonly TeamId[];
		/** What the task accepts; everything by default. Other sections only show what is there. */
		channels?: readonly SubmissionChannel[];
		/** Pass `getSoftwareService` from `#lib/data`. */
		software: () => Promise<SoftwareService>;
		/** Pass `getRunService` from `#lib/data`. */
		runs: () => Promise<RunService>;
		onsignedout?: () => void;
		children: Snippet;
	} = $props();

	// The owner remounts the area for another task, team or viewer, so the state is created once.
	// svelte-ignore state_referenced_locally
	const team = setTeamState(
		new TeamState({ taskId, submitter, teamIds, channels, software, runs, onsignedout })
	);
	onMount(() => team.loadOverview());

	const routeId = $derived(page.route.id ?? '');

	/** The sections of what the task accepts, and of what the team submitted before. */
	const submissions = $derived(
		[
			submissionSection('docker', {
				label: 'Docker software',
				icon: docker,
				count: team.docker.value?.software.length,
				countLabel: 'Docker software'
			}),
			submissionSection('code', {
				label: 'Code',
				icon: code,
				count: team.code.value?.software.length,
				countLabel: 'code submissions'
			}),
			submissionSection('runs', {
				label: 'Run uploads',
				icon: folderUpload,
				count: team.uploads.value?.length,
				countLabel: 'upload groups'
			})
		].filter((item) => item !== undefined)
	);

	const groups = $derived([
		{ title: 'Submissions', items: submissions },
		{
			title: 'Monitor',
			items: [
				section('/tasks/[id]/submissions/jobs', {
					label: 'Jobs',
					icon: schedule,
					count: team.jobs.value?.length,
					attention: true,
					countLabel: 'jobs running or waiting'
				})
			]
		}
	]);

	function submissionSection(
		channel: keyof typeof SECTION_OF_CHANNEL,
		item: Omit<AdminNavItem, 'href' | 'current'>
	): AdminNavItem | undefined {
		const entry = section(SECTION_OF_CHANNEL[channel], item);
		return team.accepts(channel) || item.count || entry.current ? entry : undefined;
	}

	function section(route: TeamRoute, item: Omit<AdminNavItem, 'href' | 'current'>): AdminNavItem {
		return {
			...item,
			href: teamHref(resolve(route, { id: taskId }), submitter.teamId, teamIds),
			current: routeId === route
		};
	}

	const teamOptions = $derived(teamIds.map((id) => ({ value: id, label: id })));

	function switchTeam(teamId: TeamId) {
		// The selection of the page (e.g. `?software=`) belongs to the other team, so it is dropped.
		const route = (routeId || '/tasks/[id]/submissions') as TeamRoute;
		void goto(teamHref(resolve(route, { id: taskId }), teamId, teamIds), { reset: false });
	}
</script>

{#if teamIds.length > 1}
	<div class="team">
		<CompactSelect
			label="Team"
			options={teamOptions}
			bind:value={() => submitter.teamId, switchTeam}
		/>
	</div>
{/if}
<div class="area">
	<AdminNav {groups} label="Submission sections" />
	<div class="content">{@render children()}</div>
</div>

<style>
	.team {
		display: flex;
		justify-content: flex-end;
		max-width: var(--content-max-width);
		margin-top: 0.5rem;
	}

	.area {
		display: grid;
		grid-template-columns: 13.5rem minmax(0, 1fr);
		align-items: start;
		gap: 2.5rem;
		max-width: var(--content-max-width);
		margin: 0.5rem 0 3rem;
	}

	.content {
		min-width: 0;
	}

	@media (width < 1024px) {
		.area {
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
			margin-top: 0;
		}
	}
</style>
