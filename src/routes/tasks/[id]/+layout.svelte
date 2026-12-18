<script lang="ts">
	import { page } from '$app/state';
	import { canAdministerTask } from '#lib/components/admin/access.ts';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import { createCliTokenLoader } from '#lib/components/submit/cli-token.svelte.ts';
	import SubmitWizard from '#lib/components/submit/SubmitWizard.svelte';
	import {
		createSubmitAccessLoader,
		SubmitAccessState
	} from '#lib/components/task/submit-access.svelte.ts';
	import SubmitButton from '#lib/components/task/SubmitButton.svelte';
	import TaskHeader from '#lib/components/task/TaskHeader.svelte';
	import TaskTabs from '#lib/components/task/TaskTabs.svelte';
	import { combineStreamed, getSubmissionService, type Submitter } from '#lib/data/index.ts';
	import { returnPathOf, session } from '#lib/session/session.svelte.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const taskAndEvent = $derived(combineStreamed({ task: data.task, event: data.event }));

	const submissions = () => getSubmissionService();
	/** A request was refused with 401: the session has ended, so the header has to follow. */
	const onsignedout = () => void session.refresh();
	const loginHref = $derived(session.loginHref(returnPathOf(page.url)));

	// How the viewer can submit: checked once the viewer is known, and again when they sign in or
	// out. Nothing is requested for guests.
	const access = new SubmitAccessState(createSubmitAccessLoader({ submissions, onsignedout }));
	$effect(() => {
		const viewer = session.viewer;
		const taskId = page.params.id;
		if (viewer && taskId) void access.load(taskId, viewer);
	});

	/** The team the open wizard submits for; the wizard is closed without one. */
	let submitter: Submitter | undefined = $state();

	function submitAs(teamId: string) {
		if (access.status.kind === 'teams') submitter = { userId: access.status.userId, teamId };
	}

	function register() {
		notify.info({
			title: 'Registration is not available here yet',
			description: 'Register your team for this task on tira.io, then submit here.'
		});
	}

	// Only the header waits for the task; the view below stays mounted while it loads, so its
	// filters and selection survive. If the task fails, the error page replaces everything.
	let failure: { task: unknown; reason: unknown } | undefined = $state();
	$effect(() => {
		const task = data.task;
		Promise.resolve(task).catch((reason: unknown) => (failure = { task, reason }));
	});
	const failed = $derived(failure && failure.task === data.task ? failure : undefined);
</script>

<svelte:head>
	{#await data.task}
		<title>Loading task · TIRA</title>
	{:then task}
		<title>{task.name} · TIRA</title>
	{/await}
</svelte:head>

{#if failed}
	<ErrorView {...errorFromReason(failed.reason)} path={page.url.pathname} />
{:else}
	<div class="container container--fluid">
		{#snippet submit()}
			<SubmitButton
				status={access.status}
				{loginHref}
				onsubmit={submitAs}
				onregister={register}
				onretry={() => access.retry()}
			/>
		{/snippet}
		{#await taskAndEvent}
			<TaskHeader {submit} />
		{:then { task, event }}
			<TaskHeader {task} {event} {submit} />
		{/await}
		{#if submitter}
			{#await data.task then task}
				<SubmitWizard
					{task}
					{submitter}
					loadCliToken={createCliTokenLoader(submitter, submissions)}
					{loginHref}
					{onsignedout}
					onclose={() => (submitter = undefined)}
					ondone={notify.success}
				/>
			{/await}
		{/if}
		{#await taskAndEvent}
			<TaskTabs taskId={page.params.id ?? ''} />
		{:then { task, event }}
			<TaskTabs
				taskId={task.id}
				paperCount={event?.paperCount}
				admin={canAdministerTask(session.viewer, task)}
			/>
		{/await}
		{@render children()}
	</div>
{/if}
