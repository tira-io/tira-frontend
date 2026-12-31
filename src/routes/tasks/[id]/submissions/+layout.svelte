<!--
	The Submissions area of a task: what one of the viewer's teams submitted, and its jobs. It is
	decided in the browser who sees it, because prerendered pages contain nobody's data: until the
	viewer and their teams are known, it shows its loading state; guests and users without a team
	on the task are told what to do instead. The backend checks every request again.
-->
<script lang="ts">
	import { page } from '$app/state';
	import Button from '#lib/components/button/Button.svelte';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { refresh } from '#lib/components/icons/icons.ts';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import { getSubmitAccessState } from '#lib/components/task/submit-access.svelte.ts';
	import TeamArea from '#lib/components/team/TeamArea.svelte';
	import { firstSection } from '#lib/components/team/sections.ts';
	import Redirect from '#lib/components/team/Redirect.svelte';
	import { teamFromUrl, teamHref, type TeamRoute } from '#lib/components/team/team-url.ts';
	import {
		getRunService,
		getSoftwareService,
		getTeamRegistrationService
	} from '#lib/data/index.ts';
	import { submissionOptionsOf } from '#lib/data/submission-options.ts';
	import { session } from '#lib/session/session.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const access = getSubmitAccessState();
	const onsignedout = () => void session.refresh();
	const software = () => getSoftwareService();
	const runs = () => getRunService();
	const teamRegistration = () => getTeamRegistrationService();

	const signedOut: { status: number; error: App.Error } = {
		status: 401,
		error: {
			status: 401,
			message: 'Submissions: not signed in',
			title: 'Sign in to see your submissions',
			detail: "The Submissions area shows your team's software, uploads and jobs on this task."
		}
	};
</script>

{#snippet loading()}
	<div class="loading" aria-busy="true">
		<span class="sr-only">Loading…</span>
		<div class="rail" aria-hidden="true">
			{#each { length: 4 }, index (index)}<Skeleton height="2.25rem" block />{/each}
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
	{@const status = access.status}
	{#if !viewer || (viewer.kind === 'user' && status.kind === 'loading')}
		{@render loading()}
	{:else if viewer.kind === 'guest' || status.kind === 'signed-out'}
		<ErrorView {...signedOut} path={page.url.pathname} headingLevel={2} />
	{:else if status.kind === 'failed'}
		<div class="notice" role="alert">
			<p>Your teams on this task could not be loaded.</p>
			<Button
				label="Try again"
				icon={refresh}
				variant="outlined"
				onclick={() => void access.retry()}
			/>
		</div>
	{:else if status.kind === 'register'}
		<div class="notice">
			<h2>You have no team on this task yet</h2>
			<p>Register a team with the Register button above; its submissions are then listed here.</p>
		</div>
	{:else if status.kind === 'teams'}
		{@const requested = page.params.team}
		{@const teamId = requested && status.teamIds.includes(requested) ? requested : undefined}
		{#if !teamId}
			{@render loading()}
			{@const section = requested
				? (page.route.id as TeamRoute)
				: firstSection(submissionOptionsOf(task).channels)}
			<Redirect
				href={teamHref(
					section,
					task.id,
					requested ? status.teamIds[0] : teamFromUrl(page.url, status.teamIds)
				)}
			/>
		{:else}
			{#key `${task.id}/${status.userId}/${teamId}/${access.submissionCount}`}
				<TeamArea
					taskId={task.id}
					channels={submissionOptionsOf(task).channels}
					submitter={{ userId: status.userId, teamId }}
					teamIds={status.teamIds}
					{software}
					registration={teamRegistration}
					{runs}
					{onsignedout}
				>
					{@render children()}
				</TeamArea>
			{/key}
		{/if}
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

	.notice {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
		max-width: 44rem;
		margin: 1.5rem 0 3rem;
	}

	.notice h2 {
		margin: 0;
		font-size: 1.375rem;
	}

	.notice p {
		margin: 0;
		color: var(--color-text-muted);
	}

	@media (width < 1024px) {
		.loading {
			grid-template-columns: minmax(0, 1fr);
		}

		.rail {
			display: none;
		}
	}
</style>
