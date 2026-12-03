<!--
	@component
	The Admin area of a task, for a viewer who may manage it: the section navigation and the page of
	the current section. It owns the area's data (`AdminState`) and hands it to the pages through
	context, so moving between sections keeps what was loaded.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { RouteId } from '$app/types';
	import { onMount, type Snippet } from 'svelte';
	import type { AdminService } from '#lib/data/admin-service.ts';
	import type { TaskId } from '#lib/data/model.ts';
	import {
		code,
		database,
		groups as groupsIcon,
		rateReview,
		schedule,
		settings
	} from '../icons/icons.ts';
	import { AdminState, setAdminState } from './admin-state.svelte.ts';
	import AdminNav, { type AdminNavItem } from './AdminNav.svelte';

	type AdminRoute = Extract<RouteId, `/tasks/[id]/admin${string}`>;

	let {
		taskId,
		platformAdmin,
		service,
		onsignedout,
		children
	}: {
		taskId: TaskId;
		/** The viewer is an admin of TIRA, not only an organizer of the task. */
		platformAdmin: boolean;
		/** Pass `getAdminService` from `#lib/data`. */
		service: () => Promise<AdminService>;
		onsignedout?: () => void;
		children: Snippet;
	} = $props();

	// The owner remounts the area for another task or viewer, so the state is created once.
	// svelte-ignore state_referenced_locally
	const admin = setAdminState(new AdminState({ taskId, platformAdmin, service, onsignedout }));
	onMount(() => admin.loadOverview());

	const routeId = $derived(page.route.id ?? '');

	const groups = $derived([
		{
			title: 'Set up',
			items: [
				section('/tasks/[id]/admin', { label: 'Task settings', icon: settings, count: null }),
				section('/tasks/[id]/admin/datasets', {
					label: 'Datasets',
					icon: database,
					count: admin.datasets.value?.length,
					countLabel: 'datasets'
				})
			]
		},
		{
			title: 'Monitor',
			items: [
				section('/tasks/[id]/admin/reviews', {
					label: 'Reviews',
					icon: rateReview,
					count: admin.unreviewedRuns,
					attention: true,
					countLabel: 'runs to review'
				}),
				section('/tasks/[id]/admin/teams', {
					label: 'Teams',
					icon: groupsIcon,
					count: admin.teams.value?.length,
					countLabel: 'registered teams'
				}),
				...(platformAdmin
					? [
							section('/tasks/[id]/admin/software', {
								label: 'Software',
								icon: code,
								count: null
							})
						]
					: []),
				section('/tasks/[id]/admin/jobs', {
					label: 'Jobs',
					icon: schedule,
					count: admin.jobs.value?.length,
					attention: true,
					countLabel: 'jobs running or waiting'
				})
			]
		}
	]);

	function section(route: AdminRoute, item: Omit<AdminNavItem, 'href' | 'current'>): AdminNavItem {
		return { ...item, href: resolve(route, { id: taskId }), current: routeId === route };
	}
</script>

<div class="area">
	<AdminNav {groups} />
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

	/* Narrower, a column beside the content would squeeze the tables: the sections become a row. */
	@media (width < 1024px) {
		.area {
			grid-template-columns: minmax(0, 1fr);
			gap: 1rem;
			margin-top: 0;
		}
	}
</style>
