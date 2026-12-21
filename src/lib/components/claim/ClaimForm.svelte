<!--
	@component
	Claims an anonymous upload for one of the viewer's teams on the upload's task, like the old
	frontend's claim page: the run goes into an upload group the team already has (the approach is
	described in TIRA), or into a new one that the form describes. Guests are asked to sign in,
	users without a team on the task to register first. The claim is sent once per click.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';
	import type { AnonymousSubmissionService } from '#lib/data/anonymous-submission-service.ts';
	import type { TaskRef, UploadGroupDetails, UploadGroupId } from '#lib/data/model.ts';
	import type { SubmitAccess } from '#lib/data/submission-service.ts';
	import type { Viewer } from '#lib/data/session-service.ts';
	import Button from '../button/Button.svelte';
	import SegmentedControl from '../form/SegmentedControl.svelte';
	import SelectField from '../form/SelectField.svelte';
	import TextAreaField from '../form/TextAreaField.svelte';
	import TextField from '../form/TextField.svelte';
	import Icon from '../icons/Icon.svelte';
	import { arrowForward, checkCircle, folderUpload, refresh } from '../icons/icons.ts';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import { teamHref } from '../team/team-url.ts';
	import {
		claimTarget,
		describeClaimFailure,
		GROUP_DESCRIPTION_MAX,
		GROUP_NAME_MAX,
		validateNewGroup,
		type ClaimDeps
	} from './claim.ts';

	let {
		submissionId,
		task,
		service,
		deps,
		viewer,
		loginHref
	}: {
		/** The secret ID of the upload. */
		submissionId: string;
		/** The task of the upload's dataset. */
		task: TaskRef;
		service: AnonymousSubmissionService;
		deps: Pick<ClaimDeps, 'getSubmitAccess' | 'listUploadGroups'>;
		/** `undefined` while it is checked who is signed in. */
		viewer: Viewer | undefined;
		/** Where guests sign in, returning to this page. */
		loginHref: string;
	} = $props();

	type Loadable<T> =
		| { readonly kind: 'loading' }
		| { readonly kind: 'failed'; readonly message: string }
		| { readonly kind: 'ready'; readonly value: T };

	let access = $state.raw<Loadable<SubmitAccess>>({ kind: 'loading' });
	let teamId = $state('');
	let groups = $state.raw<Loadable<UploadGroupDetails[]>>({ kind: 'loading' });
	let choice = $state<'existing-group' | 'new-group'>('new-group');
	let groupId: UploadGroupId = $state('');
	const answers = $state({ name: '', description: '', paperUrl: '' });
	let attempted = $state(false);
	let busy = $state(false);
	let failure: string | undefined = $state();
	let claimed = $state.raw<{ groupId: UploadGroupId; teamId: string } | undefined>();

	const userId = $derived(viewer?.kind === 'user' ? viewer.username : undefined);
	const teamIds = $derived(
		access.kind === 'ready' && access.value.kind === 'teams' ? access.value.teamIds : []
	);
	const errors = $derived(attempted && choice === 'new-group' ? validateNewGroup(answers) : {});
	const groupError = $derived(
		attempted && choice === 'existing-group' && !groupId ? 'Choose an upload group.' : undefined
	);

	let accessRequest = 0;
	async function loadAccess(user: string) {
		const request = ++accessRequest;
		access = { kind: 'loading' };
		let next: Loadable<SubmitAccess>;
		try {
			next = { kind: 'ready', value: await deps.getSubmitAccess(task.id) };
		} catch (reason) {
			next = { kind: 'failed', message: describeClaimFailure(reason) };
		}
		if (request !== accessRequest || user !== userId) return;
		access = next;
		if (next.kind === 'ready' && next.value.kind === 'teams') teamId = next.value.teamIds[0];
	}

	$effect(() => {
		if (userId) void loadAccess(userId);
	});

	let groupsRequest = 0;
	async function loadGroups(team: string, user: string) {
		const request = ++groupsRequest;
		groups = { kind: 'loading' };
		let next: Loadable<UploadGroupDetails[]>;
		try {
			next = {
				kind: 'ready',
				value: await deps.listUploadGroups({ userId: user, teamId: team }, task.id)
			};
		} catch (reason) {
			next = { kind: 'failed', message: describeClaimFailure(reason) };
		}
		if (request !== groupsRequest) return;
		groups = next;
		groupId = '';
		// Like the old form, an approach described before is the usual case once there is one.
		choice = next.kind === 'ready' && next.value.length > 0 ? 'existing-group' : 'new-group';
	}

	$effect(() => {
		if (teamId && userId) void loadGroups(teamId, userId);
	});

	async function claim() {
		if (!userId || !teamId || busy) return;
		attempted = true;
		failure = undefined;
		if (
			choice === 'existing-group' ? !groupId : Object.keys(validateNewGroup(answers)).length > 0
		) {
			return;
		}
		busy = true;
		try {
			const created = await service.claim(
				{ userId, teamId },
				submissionId,
				claimTarget(choice, groupId, answers)
			);
			claimed = { groupId: created, teamId };
		} catch (reason) {
			failure = describeClaimFailure(reason);
		} finally {
			busy = false;
		}
	}

	const uploadsHref = (claim: { groupId: string; teamId: string }) =>
		teamHref(resolve('/tasks/[id]/submissions/uploads', { id: task.id }), claim.teamId, teamIds, {
			group: claim.groupId
		});
</script>

{#if claimed}
	<div class="done" role="status">
		<Icon path={checkCircle} size={28} />
		<p>
			The run now belongs to team <strong>{claimed.teamId}</strong>, in the upload group
			<code>{claimed.groupId}</code>.
		</p>
	</div>
	<Button label="Open your run uploads" trailingIcon={arrowForward} href={uploadsHref(claimed)} />
{:else if !viewer || (userId && access.kind === 'loading')}
	<div aria-busy="true">
		<span class="sr-only" role="status">Checking your teams…</span>
		<Skeleton width="60%" block />
	</div>
{:else if viewer.kind === 'guest' || (access.kind === 'ready' && access.value.kind === 'signed-out')}
	<p class="lead">Sign in to claim this run for your team.</p>
	<p class="hint">
		After signing in, you come back to this upload. The ID stays in this browser tab; it is not sent
		to the sign-in page.
	</p>
	<Button label="Sign in" href={loginHref as ResolvedPathname} />
{:else if access.kind === 'failed'}
	<div class="failure" role="alert">
		<p>{access.message}</p>
		<Button
			label="Try again"
			icon={refresh}
			variant="outlined"
			onclick={() => userId && void loadAccess(userId)}
		/>
	</div>
{:else if access.kind === 'ready' && access.value.kind === 'register'}
	<p class="lead">
		You have no team on <a href={resolve('/tasks/[id]', { id: task.id })}>{task.name}</a> yet. Register
		a team on the task, then claim the run here.
	</p>
{:else}
	{#if failure}<p class="failure" role="alert">{failure}</p>{/if}
	<div class="stack">
		{#if teamIds.length > 1}
			<SelectField
				label="Team"
				options={teamIds.map((id) => ({ value: id, label: id }))}
				bind:value={teamId}
			/>
		{/if}
		{#if groups.kind === 'loading'}
			<div aria-busy="true">
				<span class="sr-only" role="status">Loading your upload groups…</span>
				<Skeleton width="40%" block />
			</div>
		{:else if groups.kind === 'failed'}
			<div class="failure" role="alert">
				<p>{groups.message}</p>
				<Button
					label="Try again"
					icon={refresh}
					variant="outlined"
					onclick={() => userId && void loadGroups(teamId, userId)}
				/>
			</div>
		{:else}
			<p class="lead">Which approach produced the run?</p>
			{#if groups.value.length > 0}
				<SegmentedControl
					label="Approach"
					options={[
						{ value: 'existing-group', label: 'Described before' },
						{ value: 'new-group', label: 'A new approach' }
					]}
					bind:value={choice}
				/>
			{/if}
			{#if choice === 'existing-group'}
				<SelectField
					label="Upload group"
					options={groups.value.map((group) => ({
						value: group.id,
						label: group.name || group.id
					}))}
					placeholder="Choose the approach"
					bind:value={groupId}
					error={groupError}
					help="The run joins the group’s other runs, under its description."
				/>
			{:else}
				<TextField
					label="Name of the approach"
					bind:value={answers.name}
					error={errors.name}
					help="At most {GROUP_NAME_MAX} characters."
				/>
				<TextAreaField
					label="Description"
					bind:value={answers.description}
					error={errors.description}
					help="How the approach produced the run, in at most {GROUP_DESCRIPTION_MAX} characters."
				/>
				<TextField
					label="Paper"
					type="url"
					bind:value={answers.paperUrl}
					error={errors.paperUrl}
					help="Optional: a link to the paper that describes the approach."
				/>
			{/if}
			<div>
				<Button
					label={busy ? 'Claiming…' : 'Claim run'}
					icon={folderUpload}
					disabled={busy}
					onclick={claim}
				/>
			</div>
		{/if}
	</div>
{/if}

<style>
	.stack {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 1rem;
		max-width: 40rem;
	}

	.lead {
		margin: 0 0 0.5rem;
		line-height: 1.5rem;
	}

	.stack .lead {
		margin: 0;
	}

	.hint {
		margin: 0 0 0.75rem;
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.failure {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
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

	.done {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1rem;
		color: var(--color-primary);
	}

	.done p {
		margin: 0;
		color: var(--color-text);
		overflow-wrap: anywhere;
	}
</style>
