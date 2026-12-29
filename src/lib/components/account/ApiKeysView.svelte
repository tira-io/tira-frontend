<!--
	@component
	The API keys page of the account: the keys that programs use, and the sessions, i.e. where the
	user is signed in. Guests are asked to sign in. `service` resolves to `undefined` where there is
	no sign-in (the demo).
-->
<script lang="ts">
	import { describeFailure } from '#lib/components/admin/failure.ts';
	import Button from '#lib/components/button/Button.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import type { ApiKey, ApiKeyService, CreatedApiKey, NewApiKey, Viewer } from '#lib/data/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import ApiKeyCreatedDialog from './ApiKeyCreatedDialog.svelte';
	import ApiKeyForm from './ApiKeyForm.svelte';
	import { describeGroup } from './api-key-form.ts';
	import RevokeApiKeyDialog from './RevokeApiKeyDialog.svelte';

	let {
		viewer,
		loginHref,
		service,
		onlogout
	}: {
		/** `undefined` while it loads. */
		viewer: Viewer | undefined;
		loginHref: () => string;
		service: () => Promise<ApiKeyService | undefined>;
		/** Ends the session in use; rejects if that failed. */
		onlogout: () => Promise<void>;
	} = $props();

	let tokens: ApiKey[] | undefined = $state();
	let available = $state(true);
	let failure: string | undefined = $state();
	let creating = $state(false);
	let created: CreatedApiKey | undefined = $state();
	let revoking: ApiKey | undefined = $state();

	const keys = $derived((tokens ?? []).filter(({ kind }) => kind === 'key'));
	const sessions = $derived((tokens ?? []).filter(({ kind }) => kind === 'session'));
	const signedIn = $derived(viewer?.kind === 'user');

	async function load() {
		try {
			const api = await service();
			available = api !== undefined;
			tokens = api ? await api.list() : [];
			failure = undefined;
		} catch (reason) {
			failure = describeFailure(reason);
		}
	}

	// The viewer is known after the page is shown, and changes when somebody signs in elsewhere.
	$effect(() => {
		if (signedIn) void load();
		else tokens = undefined;
	});

	async function create(key: NewApiKey) {
		const api = await service();
		if (!api) throw new Error('API keys are not available here.');
		const result = await api.create(key);
		creating = false;
		created = result;
		await load();
	}

	async function revoke(token: ApiKey) {
		if (token.kind === 'session' && token.current) {
			await onlogout();
			revoking = undefined;
			return;
		}
		const api = await service();
		if (!api) throw new Error('API keys are not available here.');
		await api.revoke(token.id);
		revoking = undefined;
		notify.success({
			title: token.kind === 'session' ? 'Session ended' : 'API key revoked',
			description: token.kind === 'session' ? undefined : `${token.name} no longer works.`
		});
		await load();
	}

	const scopesOf = (token: ApiKey) => token.scopes.join(', ');
	const limitsOf = (token: ApiKey) => token.limitedTo?.join(', ') ?? 'Everything';
	const groupsOf = (token: ApiKey) =>
		token.groups && token.groups.length > 0 ? token.groups.map(describeGroup).join(', ') : 'None';
</script>

<div class="container">
	<h1>API keys</h1>
	<p class="lead">
		Programs like the TIRA client use an API key instead of your password. A key only gets what you
		give it, and you can revoke it at any time.
	</p>

	{#if viewer === undefined}
		<p class="hint">Loading…</p>
	{:else if viewer.kind === 'guest'}
		<p>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- `session.loginHref()` resolves it -->
			<a href={loginHref()}>Sign in</a> to manage your API keys.
		</p>
	{:else if !available}
		<p class="hint">This version of TIRA has no sign-in, so there are no API keys.</p>
	{:else if failure}
		<p class="failure" role="alert">{failure}</p>
		<Button label="Try again" variant="outlined" onclick={load} />
	{:else if !tokens}
		<p class="hint">Loading…</p>
	{:else}
		<section aria-labelledby="keys-heading">
			<div class="heading">
				<h2 id="keys-heading">Your API keys</h2>
				<Button label="Create API key" onclick={() => (creating = true)} />
			</div>
			{#if keys.length === 0}
				<p class="hint">You have no API key yet.</p>
			{:else}
				<div class="scroll">
					<table>
						<thead>
							<tr>
								<th>Name</th>
								<th>May do</th>
								<th>Acts for</th>
								<th>Limited to</th>
								<th>Created</th>
								<th>Expires</th>
								<th><span class="sr-only">Actions</span></th>
							</tr>
						</thead>
						<tbody>
							{#each keys as key (key.id)}
								<tr>
									<td>{key.name}</td>
									<td>{scopesOf(key)}</td>
									<td>{groupsOf(key)}</td>
									<td>{limitsOf(key)}</td>
									<td>{formatDateTime(key.createdAt)}</td>
									<td>{formatDateTime(key.expiresAt)}</td>
									<td class="actions">
										<Button label="Revoke" variant="text" onclick={() => (revoking = key)} />
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>

		<section aria-labelledby="sessions-heading">
			<h2 id="sessions-heading">Sessions</h2>
			<p class="hint">Where you are signed in. End the ones you do not use or know.</p>
			<ul class="sessions">
				{#each sessions as session (session.id)}
					<li>
						<span>
							Started {formatDateTime(session.createdAt)}, valid until
							{formatDateTime(session.expiresAt)}
							{#if session.current}<strong class="badge">This session</strong>{/if}
						</span>
						<Button
							label={session.current ? 'Sign out here' : 'End session'}
							variant="text"
							onclick={() => (revoking = session)}
						/>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

{#if creating && viewer?.kind === 'user'}
	<ApiKeyForm groups={viewer.groups ?? []} submit={create} oncancel={() => (creating = false)} />
{/if}

{#if created}
	<ApiKeyCreatedDialog
		name={created.name}
		secret={created.key}
		onclose={() => (created = undefined)}
	/>
{/if}

{#if revoking}
	{@const token = revoking}
	<RevokeApiKeyDialog
		{token}
		confirm={() => revoke(token)}
		oncancel={() => (revoking = undefined)}
	/>
{/if}

<style>
	h1 {
		margin: 1.5rem 0 0.5rem;
	}

	h2 {
		margin: 0;
		font-size: 1.25rem;
	}

	section {
		margin-block: 2rem;
	}

	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.5rem;
	}

	.lead {
		max-width: 48rem;
		color: var(--color-text-muted);
	}

	.hint {
		margin: 0.5rem 0;
		color: var(--color-text-muted);
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		padding: 0.5rem 0.75rem;
		border-bottom: 1px solid var(--color-surface-mid);
		text-align: left;
		overflow-wrap: anywhere;
	}

	th {
		color: var(--color-text-muted);
		font-weight: 600;
	}

	.actions {
		text-align: right;
		white-space: nowrap;
	}

	.sessions {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.sessions li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.25rem 0;
		border-bottom: 1px solid var(--color-surface-mid);
		font-size: 0.875rem;
	}

	.badge {
		margin-left: 0.5rem;
		padding: 0.125rem 0.5rem;
		border-radius: 1rem;
		background: var(--color-primary-container);
		font-size: 0.75rem;
	}

	.failure {
		padding: 0.625rem 0.875rem;
		border-radius: 0.75rem;
		background: var(--color-error-container);
		color: var(--color-error);
		font-size: 0.875rem;
	}
</style>
