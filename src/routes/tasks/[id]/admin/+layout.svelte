<!--
	The Admin area of a task. It is decided in the browser who sees it, because prerendered pages
	contain nobody's data: until the viewer is known, it shows its loading state; viewers who do not
	manage the task get the error page. The backend checks every request again.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { canAdministerTask, isPlatformAdmin } from '#lib/components/admin/access.ts';
	import AdminArea from '#lib/components/admin/AdminArea.svelte';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { getAdminService, type Task, type Viewer } from '#lib/data/index.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const onsignedout = () => void session.refresh();

	/** The area is created again for another viewer, so nothing loaded for one is shown to another. */
	const viewerKey = (viewer: Viewer) => (viewer.kind === 'user' ? viewer.username : 'guest');

	function describeRefusal(viewer: Viewer, task: Task): { status: number; error: App.Error } {
		if (viewer.kind === 'guest') {
			return {
				status: 401,
				error: {
					status: 401,
					message: 'Admin area: not signed in',
					title: 'Sign in to manage this task',
					detail: 'The Admin area is for the organizers of the task.'
				}
			};
		}
		return {
			status: 403,
			error: {
				status: 403,
				message: 'Admin area: not an organizer of the task',
				kind: 'forbidden',
				title: 'Only the organizers manage this task',
				detail: task.organizer
					? `The Admin area is for members of ${task.organizer.name} and the TIRA admins.`
					: 'The Admin area is for the TIRA admins.'
			}
		};
	}
</script>

{#snippet loading()}
	<div class="loading" aria-busy="true">
		<span class="sr-only">Loading…</span>
		<div class="rail" aria-hidden="true">
			{#each { length: 5 }, index (index)}<Skeleton height="2.25rem" block />{/each}
		</div>
		<div class="content" aria-hidden="true">
			<Skeleton width="12rem" height="1.75rem" block />
			<Skeleton width="60%" block />
		</div>
	</div>
{/snippet}

{#await data.task}
	{@render loading()}
{:then task}
	{@const viewer = session.viewer}
	{#if !viewer}
		{@render loading()}
	{:else if !canAdministerTask(viewer, task)}
		<ErrorView {...describeRefusal(viewer, task)} path={page.url.pathname} headingLevel={2} />
	{:else}
		{#key `${task.id}/${viewerKey(viewer)}`}
			<AdminArea
				taskId={task.id}
				platformAdmin={isPlatformAdmin(viewer)}
				service={getAdminService}
				{onsignedout}
			>
				{@render children()}
			</AdminArea>
		{/key}
	{/if}
{:catch}
	<!-- The task layout shows the error page instead. -->
{/await}

<style>
	.loading {
		display: grid;
		grid-template-columns: 13.5rem minmax(0, 1fr);
		gap: 2.5rem;
		max-width: var(--content-max-width);
		margin-top: 0.5rem;
	}

	.rail,
	.content {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	@media (width < 760px) {
		.loading {
			grid-template-columns: minmax(0, 1fr);
		}

		.rail {
			display: none;
		}
	}
</style>
