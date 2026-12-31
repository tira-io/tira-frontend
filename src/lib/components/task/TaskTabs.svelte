<!--
	@component
	The views of a task. The selected dataset is kept when switching between leaderboard and compare.
	A task of an event also has the papers of the event; admins and the task's organizers also get
	the Admin view, and members of a team on the task the team's Submissions. `actions`, e.g. the
	Submit button, stand right of the tabs.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { teamHref, type TeamRoute } from '#lib/components/team/team-url.ts';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import {
		adminPanel,
		article,
		barChart,
		compare,
		database,
		inventory
	} from '#lib/components/icons/icons.ts';
	import LinkTabs, { type LinkTab } from '#lib/components/tabs/LinkTabs.svelte';

	let {
		taskId,
		paperCount,
		submissions = false,
		teams = [],
		admin = false,
		actions
	}: {
		taskId: string;
		/** Papers of the task's event. Without it, the Papers view is only listed on its own page. */
		paperCount?: number;
		/** Show the Submissions view: the viewer is a member of a team on the task. */
		submissions?: boolean;
		/** The viewer's teams on the task; with several, the Submissions view offers to choose one. */
		teams?: readonly string[];
		/** Show the Admin view: the viewer administers the task. */
		admin?: boolean;
		actions?: Snippet;
	} = $props();

	const dataset = $derived(page.params.dataset);
	const isPapersPage = $derived(page.route.id === '/tasks/[id]/papers');
	const isSubmissionsPage = $derived(page.route.id?.startsWith('/tasks/[id]/submissions') ?? false);
	const currentTeam = $derived(isSubmissionsPage ? page.params.team : undefined);

	function chooseTeam(team: string) {
		// What the page selected (e.g. `?software=`) belongs to the other team, so it is dropped.
		const route = page.route.id;
		const section =
			currentTeam && route?.startsWith('/tasks/[id]/submissions/[team]')
				? (route as TeamRoute)
				: undefined;
		void goto(
			section
				? teamHref(section, taskId, team)
				: (`${resolve('/tasks/[id]/submissions', { id: taskId })}?team=${encodeURIComponent(team)}` as ResolvedPathname),
			{ replaceState: false }
		);
	}

	const tabs = $derived<LinkTab[]>([
		{
			label: 'Evaluations',
			icon: barChart,
			href: dataset
				? resolve('/tasks/[id]/evaluations/[dataset]', { id: taskId, dataset })
				: resolve('/tasks/[id]', { id: taskId }),
			current: ['/tasks/[id]', '/tasks/[id]/evaluations/[dataset]'].includes(page.route.id ?? '')
		},
		{
			label: 'Compare',
			icon: compare,
			href: resolve('/tasks/[id]/compare/[[dataset]]', { id: taskId, dataset }),
			current: page.route.id === '/tasks/[id]/compare/[[dataset]]'
		},
		{
			label: 'Datasets',
			icon: database,
			href: resolve('/tasks/[id]/datasets', { id: taskId }),
			current: page.route.id === '/tasks/[id]/datasets'
		},
		// On the page itself, the tab is there before the count has loaded.
		...(paperCount !== undefined || isPapersPage
			? [
					{
						label: 'Papers',
						icon: article,
						href: resolve('/tasks/[id]/papers', { id: taskId }),
						current: isPapersPage,
						count: paperCount
					}
				]
			: []),
		// Like Papers, the tab stays on its own pages while access is checked again.
		...(submissions || isSubmissionsPage
			? [
					{
						label: 'Submissions',
						icon: inventory,
						href: resolve('/tasks/[id]/submissions', { id: taskId }),
						current: isSubmissionsPage,
						menu:
							teams.length > 1
								? {
										label: 'Teams',
										items: teams.map((id) => ({
											value: id,
											label: id,
											current: id === (currentTeam ?? teams[0])
										})),
										onselect: chooseTeam
									}
								: undefined
					}
				]
			: []),
		...(admin
			? [
					{
						label: 'Admin',
						icon: adminPanel,
						href: resolve('/tasks/[id]/admin', { id: taskId }),
						current: page.route.id?.startsWith('/tasks/[id]/admin') ?? false
					}
				]
			: [])
	]);
</script>

<LinkTabs label="Task views" {tabs} end={actions} />
