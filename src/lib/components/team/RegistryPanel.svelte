<!--
	@component
	The team's Docker registry: the images it pushed, the organizers' instructions, and its login.
	The login is a secret of the team: it is only loaded when the user asks to see it, kept in this
	component alone (not in the page's data, the URL or logs) and dropped when it is hidden again.
	Asking the registry for new images takes a few seconds, so it only happens on the user's request.
-->
<script lang="ts">
	import type { DockerEnvironment, DockerImage, RegistryCredentials } from '#lib/data/model.ts';
	import { htmlToRichText } from '#lib/data/internal/rich-text.ts';
	import { describeFailure } from '../admin/failure.ts';
	import Button from '../button/Button.svelte';
	import RichText from '../dataset/RichText.svelte';
	import LabelledCopyButton from '../files/LabelledCopyButton.svelte';
	import { lock, refresh, visibilityOff } from '../icons/icons.ts';
	import Table from '../table/Table.svelte';
	import type { Column } from '../table/types.ts';
	import {
		dockerLoginCommand,
		formatBackendTime,
		formatImageSize,
		registryHost
	} from './submissions.ts';

	let {
		environment,
		onrefresh,
		loadCredentials
	}: {
		/** `undefined` while loading. */
		environment?: DockerEnvironment;
		/** Asks the registry for the current images; resolves when they are shown. */
		onrefresh: () => Promise<void>;
		/** Loads the login; `undefined` if the team has no registry. */
		loadCredentials: () => Promise<RegistryCredentials | undefined>;
	} = $props();

	type CredentialsState =
		| { readonly kind: 'hidden' }
		| { readonly kind: 'loading' }
		| { readonly kind: 'shown'; readonly credentials: RegistryCredentials }
		| { readonly kind: 'none' }
		| { readonly kind: 'failed'; readonly message: string };

	let credentials: CredentialsState = $state.raw({ kind: 'hidden' });
	let refreshing = $state(false);
	let refreshFailure: string | undefined = $state();

	const host = $derived(registryHost(environment?.images ?? []));
	const help = $derived(environment?.help ? htmlToRichText(environment.help) : undefined);

	const columns: Column<DockerImage>[] = [
		{ id: 'name', label: 'Image', value: (row) => row.name, card: 'title' },
		{
			id: 'created',
			label: 'Pushed',
			value: (row) => row.createdAt ?? '',
			text: (row) => (row.createdAt ? formatBackendTime(row.createdAt) : '–'),
			card: 'line'
		},
		{
			id: 'size',
			label: 'Size',
			type: 'number',
			align: 'end',
			value: (row) => row.size ?? 0,
			text: (row) => (row.size === undefined ? '–' : formatImageSize(row.size)),
			card: 'line'
		}
	];

	async function showCredentials() {
		credentials = { kind: 'loading' };
		try {
			const loaded = await loadCredentials();
			credentials = loaded ? { kind: 'shown', credentials: loaded } : { kind: 'none' };
		} catch (reason) {
			credentials = { kind: 'failed', message: describeFailure(reason) };
		}
	}

	async function refreshImages() {
		refreshing = true;
		refreshFailure = undefined;
		try {
			await onrefresh();
		} catch (reason) {
			refreshFailure = describeFailure(reason);
		} finally {
			refreshing = false;
		}
	}
</script>

<div class="registry">
	<div class="login">
		{#if credentials.kind === 'shown'}
			{@const { user, password } = credentials.credentials}
			<dl>
				<div>
					<dt>User</dt>
					<dd><code>{user}</code><LabelledCopyButton value={user} label="user name" /></dd>
				</div>
				<div>
					<dt>Password</dt>
					<dd><code>{password}</code><LabelledCopyButton value={password} label="password" /></dd>
				</div>
			</dl>
			<div class="command">
				<code>{dockerLoginCommand(credentials.credentials, host)}</code>
				<LabelledCopyButton
					value={dockerLoginCommand(credentials.credentials, host)}
					label="login command"
				/>
			</div>
			<Button
				label="Hide credentials"
				icon={visibilityOff}
				variant="outlined"
				onclick={() => (credentials = { kind: 'hidden' })}
			/>
		{:else}
			<p>Sign in to your team's registry with these credentials to push images.</p>
			<Button
				label="Show credentials"
				icon={lock}
				variant="outlined"
				disabled={credentials.kind === 'loading'}
				onclick={showCredentials}
			/>
			{#if credentials.kind === 'none'}
				<p class="muted">Your team has no registry on this task.</p>
			{:else if credentials.kind === 'failed'}
				<p class="failure" role="alert">{credentials.message}</p>
			{/if}
		{/if}
	</div>

	{#if help}
		<div class="help"><RichText text={help} /></div>
	{/if}

	<div class="images">
		<div class="images-head">
			<p class="muted">
				{#if environment?.lastRefresh}
					Images as of {formatBackendTime(environment.lastRefresh)}{#if environment.nextRefresh};
						checked again {formatBackendTime(environment.nextRefresh)}{/if}.
				{:else}
					Images pushed to your registry.
				{/if}
			</p>
			<Button
				label="Check for new images"
				icon={refresh}
				variant="outlined"
				disabled={refreshing || !environment}
				onclick={refreshImages}
			/>
		</div>
		{#if refreshFailure}<p class="failure" role="alert">{refreshFailure}</p>{/if}
		<Table
			label="Images in your registry"
			{columns}
			rows={[...(environment?.images ?? [])]}
			rowKey={(row) => row.name}
			loading={!environment}
			placeholderRows={2}
			searchable={false}
			urlParam={null}
			emptyText="No images yet. Push an image to your registry, then check for new images."
		/>
	</div>
</div>

<style>
	.registry {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.login {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 1rem 1.125rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
	}

	p {
		margin: 0;
	}

	dl {
		display: grid;
		gap: 0.5rem;
		margin: 0;
	}

	dl div {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr);
		align-items: center;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0;
		min-width: 0;
	}

	code {
		overflow-wrap: anywhere;
	}

	.command {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		max-width: 100%;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		background: var(--color-surface-low);
		font-size: 0.8125rem;
	}

	.help {
		padding: 0.875rem 1rem;
		border-radius: 1rem;
		background: var(--color-surface-low);
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}

	.images {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.images-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1rem;
	}

	.muted {
		color: var(--color-text-muted);
	}

	.failure {
		color: var(--color-error);
	}
</style>
