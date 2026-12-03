<!--
	@component
	The error page content. Used by `+error.svelte` and by pages whose data failed to load after they
	were shown (see `streamed()` in `#lib/data`).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import { onDestroy } from 'svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { buildTrace, errorText, reportUrl } from '#lib/components/error/error-content.ts';
	import { CopyFeedback } from '#lib/components/files/copy.svelte.ts';
	import Icon from '#lib/components/icons/Icon.svelte';
	import { arrowBack, check, close, home, remove } from '#lib/components/icons/icons.ts';
	import { session } from '#lib/session/session.svelte.ts';

	let {
		status,
		error,
		path,
		headingLevel = 1
	}: {
		status: number;
		error: App.Error | null | undefined;
		/** Path of the page that failed. */
		path: string;
		/** 2 when the error is shown below a page heading, e.g. inside the task view. */
		headingLevel?: 1 | 2;
	} = $props();

	const text = $derived(errorText(status, error?.kind, error ?? {}));
	const trace = $derived(buildTrace(status, error?.kind));
	const requestId = $derived(error?.requestId);
	const report = $derived(reportUrl({ path, status, requestId }));

	const STATE_ICONS = { ok: check, failed: close, skipped: remove };

	/** A 401 means the session ended or never existed: offer to sign in, and update the header. */
	const needsSignIn = $derived(status === 401);
	$effect(() => {
		if (needsSignIn) void session.refresh();
	});

	const copyFeedback = new CopyFeedback();
	onDestroy(() => copyFeedback.dispose());

	function goBack() {
		if (history.length > 1) history.back();
		else location.assign(resolve('/tasks'));
	}
</script>

<svelte:head>
	<title>{text.title} · TIRA</title>
</svelte:head>

<div class="container">
	<section class="card" aria-labelledby="error-title">
		<div class="content">
			<p class="status" aria-hidden="true">{status}</p>
			<div class="bars" aria-hidden="true">
				{#each [100, 78, 64, 50, 40, 30, 20, 4] as width, index (width)}
					<span style:width="{width}%" style:opacity={1 - index * 0.1}></span>
				{/each}
			</div>

			<svelte:element this={`h${headingLevel}`} id="error-title" class="title">
				<span class="sr-only">{`Error ${status}: `}</span>{text.title}
			</svelte:element>
			<p class="description">{text.description}</p>

			<div class="actions">
				<Button label="Go back" icon={arrowBack} variant="outlined" onclick={goBack} />
				{#if needsSignIn}
					<Button label="Sign in" href={session.loginHref(path) as ResolvedPathname} />
				{:else}
					<Button label="Go to tasks" icon={home} href={resolve('/tasks')} />
				{/if}
			</div>

			<a class="report" href={report} rel="external noopener noreferrer" target="_blank">
				Report this problem to the organizers
			</a>
		</div>

		<aside class="trace" aria-labelledby="trace-title">
			<h2 id="trace-title">Request trace</h2>
			<p class="path">{path}</p>

			<ol>
				{#each trace as step (step.label)}
					<li class={step.state}>
						<span class="state-icon"><Icon path={STATE_ICONS[step.state]} size={14} /></span>
						<span class="label">{step.label}</span>
						<span class="result">{step.result}</span>
					</li>
				{/each}
			</ol>

			{#if requestId}
				<div class="request-id">
					<div>
						<span class="request-id-label">Request ID</span>
						<code>{requestId}</code>
					</div>
					<button type="button" class="copy" onclick={() => copyFeedback.copy(requestId)}>
						{copyFeedback.copied ? 'Copied' : 'Copy ID'}
					</button>
					<span class="sr-only" aria-live="polite">
						{copyFeedback.copied ? 'Request ID copied' : ''}
					</span>
				</div>
			{/if}
		</aside>
	</section>
</div>

<style>
	.card {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(16rem, 22rem);
		margin-block: 1rem;
		overflow: hidden;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.5rem;
		background: var(--color-surface-raised);
	}

	.content {
		padding: 2.5rem 2rem 2rem;
	}

	.status {
		margin: 0;
		color: var(--color-primary);
		font-size: clamp(5rem, 14vw, 8.5rem);
		font-weight: 800;
		line-height: 0.9;
		letter-spacing: -0.03em;
	}

	.bars {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		width: min(100%, 10.5rem);
		margin-block: 1.25rem 2rem;
	}

	.bars span {
		display: block;
		height: 0.25rem;
		border-radius: 0.125rem;
		background: var(--color-primary);
	}

	.title {
		margin: 0 0 0.5rem;
		font-size: 1.75rem;
		line-height: 2.25rem;
	}

	.description {
		max-width: 26rem;
		margin: 0 0 1.75rem;
		color: var(--color-text-muted);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 1.75rem;
	}

	.report {
		font-size: 0.875rem;
		font-weight: 500;
	}

	.trace {
		padding: 1.5rem 1.25rem;
		background: var(--color-surface-low);
	}

	h2 {
		margin: 0;
		font-size: 1rem;
		line-height: 1.5rem;
	}

	.path {
		margin: 0 0 1rem;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
		overflow-wrap: anywhere;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--color-outline-variant);
	}

	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.625rem;
		border-bottom: 1px solid var(--color-outline-variant);
		font-size: 0.875rem;
	}

	.state-icon {
		display: grid;
		flex: none;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
	}

	.ok .state-icon {
		background: var(--color-primary-container);
		color: var(--color-primary);
	}

	.failed .state-icon {
		background: var(--color-error);
		color: var(--color-on-dark);
	}

	.skipped .state-icon {
		color: var(--color-text-muted);
	}

	.label {
		flex: 1;
	}

	.result {
		color: var(--color-primary);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.failed .result {
		color: var(--color-error);
	}

	.skipped .label,
	.skipped .result {
		color: var(--color-text-muted);
		font-weight: 400;
	}

	.request-id {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 1.25rem;
	}

	.request-id-label {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	code {
		font-family: inherit;
		font-size: 0.875rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.copy {
		flex: none;
		padding: 0.25rem 0.5rem;
		border: 0;
		border-radius: 0.5rem;
		background: none;
		color: var(--color-primary);
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.copy:hover {
		background: var(--color-primary-container);
	}

	@media (width < 760px) {
		.card {
			grid-template-columns: 1fr;
		}

		.content {
			padding: 2rem 1.25rem 1.5rem;
		}
	}
</style>
