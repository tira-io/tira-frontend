<!--
	@component
	The Submissions area of a task for one of the viewer's teams: the section navigation, a choice
	of the team for users with several, and the page of the current section. It owns the area's data
	(`TeamState`) and hands it to the pages through context, so moving between sections keeps what
	was loaded. The owner creates it again for another task, team or viewer.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { onMount, type Snippet } from 'svelte';
	import type { RunService } from '#lib/data/run-service.ts';
	import type { SoftwareService } from '#lib/data/software-service.ts';
	import type { TeamRegistrationService } from '#lib/data/team-registration-service.ts';
	import type { Submitter } from '#lib/data/submission-service.ts';
	import type { SubmissionChannel, TaskId, TeamId } from '#lib/data/model.ts';
	import AdminNav, { type AdminNavItem } from '../admin/AdminNav.svelte';
	import { assignment, code, docker, folderUpload, schedule } from '../icons/icons.ts';
	import { SECTION_OF_CHANNEL } from './sections.ts';
	import { setTeamState, TeamState } from './team-state.svelte.ts';
	import { teamHref, type TeamRoute } from './team-url.ts';

	let {
		taskId,
		submitter,
		teamIds,
		channels,
		software,
		runs,
		registration,
		onsignedout,
		children
	}: {
		taskId: TaskId;
		submitter: Submitter;
		/** All teams of the viewer on the task. */
		teamIds: readonly TeamId[];
		/** What the task accepts; everything by default. Other sections only show what is there. */
		channels?: readonly SubmissionChannel[];
		/** Pass `getSoftwareService` from `#lib/data`. */
		software: () => Promise<SoftwareService>;
		/** Pass `getRunService` from `#lib/data`. */
		runs: () => Promise<RunService>;
		/** Pass `getTeamRegistrationService` from `#lib/data`. */
		registration?: () => Promise<TeamRegistrationService>;
		onsignedout?: () => void;
		children: Snippet;
	} = $props();

	// The owner remounts the area for another task, team or viewer, so the state is created once.
	// svelte-ignore state_referenced_locally
	const team = setTeamState(
		new TeamState({
			taskId,
			submitter,
			teamIds,
			channels,
			software,
			runs,
			registration,
			onsignedout
		})
	);
	onMount(() => team.loadOverview());

	const REGISTRATION = '/tasks/[id]/submissions/[team]/registration';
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
		// Only a team that registered has a registration to show.
		...(team.details.value || routeId === REGISTRATION
			? [
					{
						title: 'Team',
						items: [
							section(REGISTRATION, {
								label: 'Your Registration',
								icon: assignment,
								count: null
							})
						]
					}
				]
			: []),
		{
			title: 'Monitor',
			items: [
				section('/tasks/[id]/submissions/[team]/jobs', {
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
			href: teamHref(route, taskId, submitter.teamId),
			current: routeId === route
		};
	}
</script>

<div class="area">
	<AdminNav {groups} label="Submission sections" />
	<div class="content">{@render children()}</div>
</div>

<style>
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
