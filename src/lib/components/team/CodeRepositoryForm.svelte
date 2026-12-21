<!--
	@component
	Creates the Git repository a team pushes its code to, like the old code submission form: the
	GitHub account that owns it and whether it may be public. A GitHub Action in it builds the image
	and submits it to TIRA; the Submit button explains how to set that up.
-->
<script lang="ts">
	import type { CodeRepository } from '#lib/data/model.ts';
	import { describeFailure } from '../admin/failure.ts';
	import Button from '../button/Button.svelte';
	import Switch from '../form/Switch.svelte';
	import TextField from '../form/TextField.svelte';
	import { github, openInNew } from '../icons/icons.ts';

	let {
		repository,
		oncreate
	}: {
		/** The repository created on this page; the backend does not list an earlier one. */
		repository?: CodeRepository;
		oncreate: (options: { owner: string; allowPublicRepository: boolean }) => Promise<void>;
	} = $props();

	let owner = $state('');
	let allowPublicRepository = $state(false);
	let error: string | undefined = $state();
	let failure: string | undefined = $state();
	let busy = $state(false);

	async function create(event?: SubmitEvent) {
		event?.preventDefault();
		error = owner.trim()
			? undefined
			: 'Enter the GitHub account or organization that owns the repository.';
		if (error || busy) return;
		busy = true;
		failure = undefined;
		try {
			await oncreate({ owner: owner.trim(), allowPublicRepository });
		} catch (reason) {
			failure = describeFailure(reason);
		} finally {
			busy = false;
		}
	}
</script>

{#if repository}
	<div class="created">
		<p>
			Your repository is ready{repository.owner ? `, owned by ${repository.owner}` : ''}. Push your
			code to it; its GitHub Action builds your software and adds it here.
		</p>
		<Button
			label="Open repository"
			icon={openInNew}
			variant="outlined"
			externalHref={repository.url}
		/>
	</div>
{:else}
	<form class="form" onsubmit={create} novalidate>
		<p>
			TIRA creates a private GitHub repository with an Action that builds your image and submits it.
			Code submissions record the commit of every run, so they are the recommended way to submit.
		</p>
		<TextField
			label="GitHub account or organization"
			bind:value={owner}
			{error}
			help="It is invited to the repository."
		/>
		<Switch
			bind:checked={allowPublicRepository}
			label="The repository may be public"
			description="Otherwise it stays private; organizers can always see it."
		/>
		{#if failure}<p class="failure" role="alert">{failure}</p>{/if}
		<div>
			<Button
				label="Create repository"
				icon={github}
				disabled={busy}
				onclick={() => void create()}
			/>
		</div>
	</form>
{/if}

<style>
	.form,
	.created {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 1rem;
		max-width: 40rem;
	}

	.created {
		align-items: flex-start;
	}

	p {
		margin: 0;
		line-height: 1.5rem;
	}

	.failure {
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}
</style>
