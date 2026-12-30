<!--
	@component
	The dialog to create an API key: a name, the groups it may act for, what it may do and when it
	expires. A key never has more rights than its owner, and no group
	unless the user ticks it. `submit` creates the key and rejects if that fails; an
	`ApiKeyFieldError` puts the backend's message at the field it names.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import Button from '#lib/components/button/Button.svelte';
	import CheckboxGroup from '#lib/components/form/CheckboxGroup.svelte';
	import SelectField from '#lib/components/form/SelectField.svelte';
	import TextField from '#lib/components/form/TextField.svelte';
	import Modal from '#lib/components/modal/Modal.svelte';
	import { describeFailure } from '#lib/components/admin/failure.ts';
	import {
		API_KEY_SCOPES,
		ApiKeyFieldError,
		type ApiKeyField,
		type ApiKeyScope,
		type NewApiKey
	} from '#lib/data/api-key-service.ts';
	import {
		EXPIRY_DAYS,
		describeGroup,
		isKeyGroup,
		emptyDraft,
		toNewApiKey,
		validateDraft
	} from './api-key-form.ts';

	let {
		groups: owned,
		submit,
		oncancel
	}: {
		/** The groups of the owner. The key may get those that keys can have, see `isKeyGroup`. */
		groups: readonly string[];
		submit: (key: NewApiKey) => Promise<void>;
		oncancel: () => void;
	} = $props();

	const groups = $derived(owned.filter(isKeyGroup));
	const draft = $state(emptyDraft());
	// Everything is ticked at first; users take away what the key does not need.
	draft.groups = untrack(() => [...groups]);
	draft.scopes = API_KEY_SCOPES.map(({ id }) => id);
	let serverErrors: Partial<Record<ApiKeyField, string>> = $state({});
	let failure: string | undefined = $state();
	let busy = $state(false);
	/** Whether the user has tried to send it: before that, an empty form shows no complaints. */
	let attempted = $state(false);

	const scopeOptions = API_KEY_SCOPES.map(({ id, label }) => ({ value: id, label }));
	const groupOptions = $derived(groups.map((value) => ({ value, label: describeGroup(value) })));
	const expiryOptions = EXPIRY_DAYS.map((days) => ({ value: String(days), label: `${days} days` }));
	let days = $state(String(draft.days));
	$effect(() => {
		draft.days = Number(days);
	});

	function toggle<T extends string>(list: readonly T[], value: T): T[] {
		return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
	}

	// Once the user has tried, the messages follow what they change.
	const problems = $derived(
		attempted ? { ...validateDraft(draft), ...serverErrors } : serverErrors
	);

	async function send() {
		attempted = true;
		serverErrors = {};
		failure = undefined;
		if (Object.keys(validateDraft(draft)).length > 0) {
			failure = 'Please check the marked fields.';
			return;
		}
		busy = true;
		try {
			await submit(toNewApiKey(draft, new Date()));
		} catch (reason) {
			if (reason instanceof ApiKeyFieldError) serverErrors = { ...reason.fields };
			else failure = describeFailure(reason);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet footer()}
	{#if failure}<p class="error footer-error" role="alert">{failure}</p>{/if}
	<Button label="Cancel" variant="text" disabled={busy} onclick={oncancel} />
	<span class="spacer"></span>
	<Button label={busy ? 'Creating…' : 'Create API key'} disabled={busy} onclick={send} />
{/snippet}

<Modal title="Create an API key" size="compact" onclose={oncancel} {footer}>
	<form
		onsubmit={(event) => {
			event.preventDefault();
			void send();
		}}
	>
		<TextField label="Name" bind:value={draft.name} error={problems.name} />

		{#if groups.length > 0}
			<div>
				<div class="shortcuts">
					<Button
						label="Select all"
						variant="text"
						onclick={() => {
							draft.groups = [...groups];
						}}
					/>
					<Button
						label="Select none"
						variant="text"
						onclick={() => {
							draft.groups = [];
						}}
					/>
				</div>
				<CheckboxGroup
					label="Teams and organizations the key may act for"
					options={groupOptions}
					checked={(group) => draft.groups.includes(group)}
					ontoggle={(group) => {
						draft.groups = toggle(draft.groups, group);
					}}
				/>
				<p class="hint">
					Without a tick, the key works for nothing that belongs to a team or an organization. It
					never has more rights than you, and loses those you lose.
				</p>
				{#if problems.groups}<p class="error" role="alert">{problems.groups}</p>{/if}
			</div>
		{/if}

		<div>
			<CheckboxGroup
				label="Permissions"
				options={scopeOptions}
				checked={(scope) => draft.scopes.includes(scope as ApiKeyScope)}
				ontoggle={(scope) => {
					draft.scopes = toggle(draft.scopes, scope as ApiKeyScope);
				}}
			/>
			{#if problems.scopes}<p class="error" role="alert">{problems.scopes}</p>{/if}
		</div>

		<SelectField
			label="Expires after"
			options={expiryOptions}
			bind:value={days}
			error={problems.expiresAt}
		/>

		<button type="submit" hidden>Create API key</button>
	</form>
</Modal>

<style>
	form {
		display: grid;
		gap: 1rem;
		padding: 0.25rem 0;
	}

	.hint {
		margin: 0.25rem 0 0;
		color: var(--color-text-muted);
		font-size: 0.8125rem;
	}

	.shortcuts {
		display: flex;
		gap: 0.5rem;
	}

	.error {
		margin: 0.25rem 0 0;
		color: var(--color-error);
		font-size: 0.875rem;
	}

	.footer-error {
		margin: 0;
	}

	.spacer {
		flex: 1;
	}
</style>
