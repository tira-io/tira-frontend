<script lang="ts">
	import { page } from '$app/state';
	import ErrorView from '#lib/components/error/ErrorView.svelte';
	import { errorFromReason } from '#lib/components/error/error-content.ts';
	import CopyButton from '#lib/components/files/CopyButton.svelte';
	import Link from '#lib/components/link/Link.svelte';
	import Skeleton from '#lib/components/skeleton/Skeleton.svelte';
	import TaskPills from '#lib/components/system/TaskPills.svelte';
	import type { System, SystemDetails } from '#lib/data/index.ts';
	import { SYSTEM_KIND_LABELS } from '#lib/data/labels.ts';
	import { teamPath } from '#lib/paths.ts';
	import type { PageProps } from './$types';

	type Content = { system: System; details?: SystemDetails };

	let { data, params }: PageProps = $props();
</script>

<svelte:head>
	<title>{params.system} · TIRA</title>
</svelte:head>

{#await data.content}
	{@render body()}
{:then content}
	{@render body(content)}
{:catch reason}
	<ErrorView {...errorFromReason(reason)} path={page.url.pathname} />
{/await}

<!-- The system, or its loading state when `content` is undefined. -->
{#snippet body(content?: Content)}
	{@const details = content?.details}
	<div class="container" aria-busy={!content}>
		{#if !content}<p class="sr-only" role="status">Loading system…</p>{/if}

		<h1>{params.system}</h1>

		{#if details?.description}<p class="description">{details.description}</p>{/if}

		<dl>
			<dt>Team</dt>
			<dd><Link href={teamPath(params.team)}>{params.team}</Link></dd>
			<dt>Type</dt>
			<dd>
				{#if content}
					{SYSTEM_KIND_LABELS[content.system.kind]}
				{:else}
					<Skeleton width="8ch" />
				{/if}
			</dd>
			{#if !content}
				<dt>Tasks</dt>
				<dd><Skeleton width="22ch" height="1.125rem" /></dd>
			{:else if content.system.taskIds.length > 0}
				<dt>Tasks</dt>
				<dd><TaskPills taskIds={content.system.taskIds} /></dd>
			{/if}
			{#if details?.image}
				<dt>Docker image</dt>
				<dd class="copyable">
					<code>{details.image}</code>
					<CopyButton value={details.image} label="Docker image" />
				</dd>
			{/if}
			{#if details?.command}
				<dt>Command</dt>
				<dd class="copyable">
					<code>{details.command}</code>
					<CopyButton value={details.command} label="command" />
				</dd>
			{/if}
			{#if details?.reRanker}
				<dt>Re-ranker</dt>
				<dd>Re-ranks the output of another system</dd>
			{/if}
			{#if details?.paperUrl}
				<dt>Paper</dt>
				<dd><a href={details.paperUrl} rel="external noreferrer">{details.paperUrl}</a></dd>
			{/if}
		</dl>

		{#if content && !details}
			<p class="note">
				{content.system.kind === 'docker'
					? 'TIRA has no further public details for this system.'
					: `${SYSTEM_KIND_LABELS[content.system.kind]} systems have no further public details.`}
			</p>
		{/if}
	</div>
{/snippet}

<style>
	h1 {
		margin-block: 1rem 0.5rem;
		font-size: 1.5rem;
		line-height: 2rem;
		overflow-wrap: anywhere;
	}

	.description {
		max-width: 70ch;
		margin-block: 0 1rem;
		white-space: pre-line;
	}

	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		align-items: baseline;
		gap: 0.5rem 1.5rem;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.copyable {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin-block: -0.375rem;
	}

	code {
		font-size: 0.875rem;
	}

	.note {
		margin-block: 1rem 0;
		color: var(--color-text-muted);
	}
</style>
