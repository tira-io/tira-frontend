<!--
	@component
	The dialog to create an API key: a name, what it may do, the groups it may act for, what it
	is limited to and when it expires. A key never has more rights than its owner, and no group
	unless the user ticks it. `submit` creates the key and rejects if that fails; an
	`ApiKeyFieldError` puts the backend's message at the field it names.
-->
<script lang="ts">
	import Button from '#lib/components/button/Button.svelte';
	import CheckboxGroup from '#lib/components/form/CheckboxGroup.svelte';
	import SelectField from '#lib/components/form/SelectField.svelte';
	import TextAreaField from '#lib/components/form/TextAreaField.svelte';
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
		emptyDraft,
		toNewApiKey,
		validateDraft
	} from './api-key-form.ts';

	let {
		groups,
		submit,
		oncancel
	}: {
		/** The groups of the owner, which the key may get. */
		groups: readonly string[];
		submit: (key: NewApiKey) => Promise<void>;
		oncancel: () => void;
	} = $props();

	const draft = $state(emptyDraft());
	let serverErrors: Partial<Record<ApiKeyField, string>> = $state({});
	let failure: string | undefined = $state();
	let busy = $state(false);
	/** Whether the user has tried to send it: before that, an empty form shows no complaints. */
	let attempted = $state(false);

	const scopeOptions = API_KEY_SCOPES.map(({ id, label, description }) => ({
		value: id,
		label: `${label}: ${description}`
	}));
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
		if (Object.keys(validateDraft(draft)).length > 0) return;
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
		<TextField
			label="Name"
			bind:value={draft.name}
			error={problems.name}
			help="What the key is for, e.g. the machine or program that uses it."
		/>

		<div>
			<CheckboxGroup
				label="What the key may do"
				options={scopeOptions}
				checked={(scope) => draft.scopes.includes(scope as ApiKeyScope)}
				ontoggle={(scope) => (draft.scopes = toggle(draft.scopes, scope as ApiKeyScope))}
			/>
			{#if problems.scopes}<p class="error" role="alert">{problems.scopes}</p>{/if}
		</div>

		{#if groups.length > 0}
			<div>
				<CheckboxGroup
					label="Teams and organizations the key may act for"
					options={groupOptions}
					checked={(group) => draft.groups.includes(group)}
					ontoggle={(group) => (draft.groups = toggle(draft.groups, group))}
				/>
				<p class="hint">
					Without a tick, the key works for nothing that belongs to a team or an organization. It
					never has more rights than you, and loses those you lose.
				</p>
				<div class="shortcuts">
					<Button label="Select all" variant="text" onclick={() => (draft.groups = [...groups])} />
					<Button label="Select none" variant="text" onclick={() => (draft.groups = [])} />
				</div>
				{#if problems.groups}<p class="error" role="alert">{problems.groups}</p>{/if}
			</div>
		{/if}

		<fieldset>
			<legend>Where the key works</legend>
			<label>
				<input
					type="radio"
					name="limit"
					checked={!draft.limitToEntries}
					onchange={() => (draft.limitToEntries = false)}
				/>
				Everywhere you may
			</label>
			<label>
				<input
					type="radio"
					name="limit"
					checked={draft.limitToEntries}
					onchange={() => (draft.limitToEntries = true)}
				/>
				Only for some organizations, tasks and datasets
			</label>
			{#if draft.limitToEntries}
				<TextAreaField
					label="Entries"
					bind:value={draft.entries}
					error={problems.limitedTo}
					help="One per line or separated by commas, e.g. tasks/touche or organizations/webis."
					monospace
				/>
			{/if}
		</fieldset>

		<SelectField
			label="Expires after"
			options={expiryOptions}
			bind:value={days}
			error={problems.expiresAt}
		/>

		{#if failure}<p class="error" role="alert">{failure}</p>{/if}
		<button type="submit" hidden>Create API key</button>
	</form>
</Modal>

<style>
	form {
		display: grid;
		gap: 1rem;
		padding: 0.25rem 0;
	}

	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 0.375rem;
		padding: 0;
		font-size: 0.8125rem;
		font-weight: 700;
	}

	fieldset label {
		display: flex;
		gap: 0.5rem;
		padding: 0.125rem 0;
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

	.spacer {
		flex: 1;
	}
</style>
