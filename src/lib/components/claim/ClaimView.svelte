<!--
	@component
	The claim page's content: a field for the secret ID of an anonymous upload, what is known about
	the upload (dataset and task, when it was uploaded, its `ir_metadata`, notebook, repository and
	download), and the form to claim it for a team.

	The ID comes from the owner (the page keeps it in the URL's hash, never in a path or query, see
	`claim.ts`); a new ID is reported with `onlookup`. It is never written into headings or titles.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { AnonymousSubmissionService } from '#lib/data/anonymous-submission-service.ts';
	import type { AnonymousSubmission, Dataset, RunMetadata } from '#lib/data/model.ts';
	import type { Viewer } from '#lib/data/session-service.ts';
	import Button from '../button/Button.svelte';
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import TextField from '../form/TextField.svelte';
	import Icon from '../icons/Icon.svelte';
	import { article, code, download, openInNew, refresh, search } from '../icons/icons.ts';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { describeClaimFailure, normalizeClaimId, type ClaimDeps } from './claim.ts';
	import ClaimForm from './ClaimForm.svelte';

	let {
		id,
		onlookup,
		deps,
		viewer,
		loginHref
	}: {
		/** The ID to show; `undefined` until the owner enters one. */
		id: string | undefined;
		/** The user entered a (new) ID. */
		onlookup: (id: string) => void;
		deps: ClaimDeps;
		/** `undefined` while it is checked who is signed in. */
		viewer: Viewer | undefined;
		/** Where guests sign in, returning to this page. */
		loginHref: string;
	} = $props();

	type Lookup =
		| { readonly kind: 'idle' }
		| { readonly kind: 'loading' }
		| { readonly kind: 'missing' }
		| { readonly kind: 'failed'; readonly message: string }
		| {
				readonly kind: 'ready';
				readonly service: AnonymousSubmissionService;
				readonly submission: AnonymousSubmission;
				/** `undefined` if the dataset is unknown: then the upload cannot be claimed here. */
				readonly dataset?: Pick<Dataset, 'id' | 'name' | 'task'>;
		  };

	// svelte-ignore state_referenced_locally
	let input = $state(id ?? '');
	let inputError: string | undefined = $state();
	let lookup = $state.raw<Lookup>({ kind: 'idle' });

	let request = 0;
	async function load(submissionId: string) {
		const current = ++request;
		lookup = { kind: 'loading' };
		metadata = {};
		shownMetadata = undefined;
		let next: Lookup;
		try {
			const service = await deps.anonymous();
			const submission = await service.getSubmission(submissionId);
			if (!submission) next = { kind: 'missing' };
			else {
				// Without the dataset the upload is still shown; only claiming needs its task.
				const dataset = await deps.getDataset(submission.datasetId).catch(() => undefined);
				next = { kind: 'ready', service, submission, dataset };
			}
		} catch (reason) {
			next = { kind: 'failed', message: describeClaimFailure(reason) };
		}
		if (current === request) lookup = next;
	}

	$effect(() => {
		if (id) {
			input = id;
			void load(id);
		} else lookup = { kind: 'idle' };
	});

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const normalized = normalizeClaimId(input);
		inputError = normalized
			? undefined
			: 'This is not an upload ID. Paste the ID the TIRA client printed.';
		if (!normalized) return;
		if (normalized === id) void load(normalized);
		else onlookup(normalized);
	}

	type MetadataState =
		| { readonly kind: 'loading' }
		| { readonly kind: 'missing' }
		| { readonly kind: 'failed'; readonly message: string }
		| { readonly kind: 'ready'; readonly value: RunMetadata };

	/** Loaded `ir_metadata` documents by name, for this upload. */
	let metadata: Record<string, MetadataState> = $state({});
	let shownMetadata: string | undefined = $state();

	async function showMetadata(
		service: AnonymousSubmissionService,
		submissionId: string,
		name: string
	) {
		shownMetadata = shownMetadata === name ? undefined : name;
		if (!shownMetadata || metadata[name]?.kind === 'ready') return;
		metadata[name] = { kind: 'loading' };
		try {
			const value = await service.getMetadata(submissionId, name);
			metadata[name] = value ? { kind: 'ready', value } : { kind: 'missing' };
		} catch (reason) {
			metadata[name] = { kind: 'failed', message: describeClaimFailure(reason) };
		}
	}
</script>

<form class="lookup" onsubmit={submit}>
	<div class="field">
		<TextField
			label="Ownership ID"
			bind:value={input}
			error={inputError}
			monospace
			help="The ID the TIRA client printed when you uploaded the run without signing in."
		/>
	</div>
	<button type="submit" class="go"><Icon path={search} size={20} />Show upload</button>
</form>

{#if lookup.kind === 'loading'}
	<div class="card" aria-busy="true">
		<span class="sr-only" role="status">Loading the upload…</span>
		<Skeleton width="70%" block />
		<Skeleton width="45%" block />
	</div>
{:else if lookup.kind === 'missing'}
	<p class="card" role="status">
		No upload has this ID. Check that you copied the whole ID, or upload the run again.
	</p>
{:else if lookup.kind === 'failed'}
	<div class="failure" role="alert">
		<p>{lookup.message}</p>
		<Button
			label="Try again"
			icon={refresh}
			variant="outlined"
			onclick={() => id && void load(id)}
		/>
	</div>
{:else if lookup.kind === 'ready'}
	{@const { service, submission, dataset } = lookup}
	{@const notebookUrl = service.getNotebookUrl(submission)}
	<section class="card" aria-labelledby="claim-details">
		<h2 id="claim-details">The upload</h2>
		<p>
			Uploaded {submission.createdAt} to the dataset
			{#if dataset}
				<a href={resolve('/datasets/[id]', { id: dataset.id })}>{dataset.name}</a>
				of the task
				<a href={resolve('/tasks/[id]', { id: dataset.task.id })}>{dataset.task.name}</a>.
			{:else}
				<code>{submission.datasetId}</code>.
			{/if}
		</p>
		<div class="links">
			<a href={service.getDownloadUrl(submission.id)} rel="external">
				<Icon path={download} size={18} />Download the run
			</a>
			{#if notebookUrl}
				<a href={notebookUrl} target="_blank" rel="external noopener noreferrer">
					<Icon path={article} size={18} />Jupyter notebook
				</a>
			{/if}
			{#if submission.gitRepository}
				<a href={submission.gitRepository} target="_blank" rel="external noopener noreferrer">
					<Icon path={code} size={18} />Git repository
				</a>
			{/if}
		</div>
		{#if submission.metadataNames.length > 0}
			<h3>
				Metadata in the
				<a
					href="https://github.com/irgroup/ir_metadata"
					target="_blank"
					rel="external noopener noreferrer"
				>
					ir_metadata<Icon path={openInNew} size={14} />
				</a>
				format
			</h3>
			<ul class="metadata">
				{#each submission.metadataNames as name (name)}
					{@const state = metadata[name]}
					<li>
						<button
							type="button"
							class="document"
							aria-expanded={shownMetadata === name}
							onclick={() => showMetadata(service, submission.id, name)}
						>
							{name}
						</button>
						{#if shownMetadata === name}
							{#if !state || state.kind === 'loading'}
								<Skeleton width="50%" block />
							{:else if state.kind === 'missing'}
								<p class="muted">The document is empty.</p>
							{:else if state.kind === 'failed'}
								<p class="failure" role="alert">{state.message}</p>
							{:else}
								<div class="raw">
									<LabelledCopyButton label={name} value={state.value.raw} />
									<pre>{state.value.raw}</pre>
								</div>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="card" aria-labelledby="claim-form">
		<h2 id="claim-form">Claim ownership</h2>
		<p class="muted">
			As the owner, your team can describe the run and submit it to the task, like its other runs.
		</p>
		{#if dataset}
			<ClaimForm
				submissionId={submission.id}
				task={dataset.task}
				{service}
				{deps}
				{viewer}
				{loginHref}
			/>
		{:else}
			<p role="status">
				The dataset of this upload is unknown to TIRA, so it cannot be claimed here. Please contact
				the organizers of the task.
			</p>
		{/if}
	</section>
{/if}

<style>
	.lookup {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 0.75rem;
		max-width: 48rem;
		margin-bottom: 1.5rem;
	}

	.field {
		flex: 1;
		min-width: 16rem;
	}

	.go {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		height: 3.5rem;
		padding: 0 1.25rem 0 1rem;
		border: 0;
		border-radius: 1.75rem;
		background: var(--color-primary);
		color: var(--color-on-dark);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.card {
		max-width: 48rem;
		margin: 0 0 1.5rem;
		padding: 1.25rem 1.5rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
	}

	h2 {
		margin: 0 0 0.5rem;
		font-size: 1.25rem;
	}

	h3 {
		margin: 1.25rem 0 0.5rem;
		font-size: 1rem;
	}

	h3 a {
		display: inline-flex;
		align-items: center;
		gap: 0.125rem;
	}

	p {
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.25rem;
	}

	.links a {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		font-weight: 600;
	}

	.metadata {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.document {
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: none;
		color: var(--color-text);
		font: inherit;
		font-family: ui-monospace, monospace;
		font-size: 0.875rem;
		cursor: pointer;
	}

	.document[aria-expanded='true'] {
		border-color: var(--color-primary);
		color: var(--color-primary);
	}

	.raw {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.25rem;
		margin-top: 0.5rem;
	}

	pre {
		align-self: stretch;
		max-height: 20rem;
		margin: 0;
		overflow: auto;
		padding: 0.75rem 1rem;
		border-radius: 0.5rem;
		background: var(--color-surface-low);
		font-size: 0.8125rem;
	}

	.muted {
		color: var(--color-text-muted);
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		max-width: 48rem;
		margin: 0 0 1rem;
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.failure p {
		flex: 1;
		margin: 0;
	}
</style>
