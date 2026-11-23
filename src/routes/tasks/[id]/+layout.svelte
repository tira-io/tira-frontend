<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import SubmitWizard from '#lib/components/submit/SubmitWizard.svelte';
	import TaskHeader from '#lib/components/task/TaskHeader.svelte';
	import TaskTabs from '#lib/components/task/TaskTabs.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let submitting = $state(false);
	const submit = () => {
		submitting = true;
	};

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
		{#await data.task}
			<TaskHeader onsubmit={submit} />
		{:then task}
			<TaskHeader {task} onsubmit={submit} />
		{/await}
		{#if submitting}
			{#await data.task then task}
				<SubmitWizard {task} onclose={() => (submitting = false)} ondone={notify.success} />
			{/await}
		{/if}
		<TaskTabs taskId={page.params.id ?? ''} />
		{@render children()}
	</div>
{/if}
