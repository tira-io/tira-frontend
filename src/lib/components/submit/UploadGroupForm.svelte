<!--
	@component
	Choice of the upload group for a run upload: one the team has already, or a new one for an
	approach, with its name and how uploaded files are named.
-->
<script lang="ts">
	import type { ResourceStatus } from '../admin/resource.svelte.ts';
	import Button from '../button/Button.svelte';
	import SelectField from '../form/SelectField.svelte';
	import Switch from '../form/Switch.svelte';
	import TextField from '../form/TextField.svelte';
	import Icon from '../icons/Icon.svelte';
	import { info, refresh } from '../icons/icons.ts';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import type { FileNaming, GroupChoice } from './wizard.svelte.ts';

	let {
		groups,
		status,
		onretry,
		importHref,
		onclose,
		groupId = $bindable(''),
		enabled = $bindable(false),
		name = $bindable(''),
		naming = $bindable('auto'),
		fileName = $bindable('')
	}: {
		groups: readonly GroupChoice[];
		/** Whether the team's groups are loaded. A new group can be created in any case. */
		status: ResourceStatus<unknown>;
		onretry: () => void;
		/** The page to import groups from other tasks on; following it calls `onclose`. */
		importHref: string;
		onclose: () => void;
		groupId?: string;
		/** Create a new group. */
		enabled?: boolean;
		name?: string;
		naming?: FileNaming;
		fileName?: string;
	} = $props();

	const namingId = $props.id();
	const groupOptions = $derived(groups.map(({ id, name }) => ({ value: id, label: name })));
</script>

<div class="group">
	{#if status.kind === 'failed'}
		<div class="empty" role="alert">
			<Icon path={info} size={22} />
			<span>Your upload groups could not be loaded. {status.message}</span>
			<Button label="Try again" icon={refresh} variant="outlined" onclick={onretry} />
		</div>
	{:else if status.kind !== 'ready'}
		<div aria-busy="true">
			<span class="sr-only">Loading your upload groups…</span>
			<Skeleton height="3.5rem" block />
		</div>
	{/if}
	{#if groups.length > 0}
		{#if !enabled}
			<SelectField
				label="Upload group"
				options={groupOptions}
				bind:value={groupId}
				placeholder="Choose an upload group"
				help="Your run is added to the runs of this approach."
			/>
		{/if}
	{:else if status.kind === 'ready'}
		<div class="empty">
			<Icon path={info} size={22} />
			<span>
				You have no upload groups yet.
				<!-- The owner passes a resolved path. -->
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href={importHref} onclick={onclose}>Import an upload group</a> if you took part in another
				task.
			</span>
		</div>
	{/if}

	<div class="box">
		<Switch
			bind:checked={enabled}
			label="I want to upload runs for a new approach"
			description="Creates a new upload group. Use one group per approach, so runs on different datasets stay documented together."
		/>

		{#if enabled}
			<TextField label="Name of the approach" bind:value={name} />

			<fieldset class="options">
				<legend class="sr-only">File naming</legend>
				<label class="option">
					<input type="radio" name="{namingId}-naming" value="auto" bind:group={naming} />
					<span>
						<strong>Rename uploaded files as configured by the organizers</strong>
						<span class="detail">Recommended. Nothing else to configure.</span>
					</span>
				</label>
				<label class="option">
					<input type="radio" name="{namingId}-naming" value="manual" bind:group={naming} />
					<span>
						<strong>I configure the file name myself</strong>
						<span class="detail">
							For expert users, for example to normalize all files of this group.
						</span>
					</span>
				</label>
			</fieldset>

			{#if naming === 'manual'}
				<TextField label="File name" bind:value={fileName} />
			{/if}
		{/if}
	</div>
</div>

<style>
	.group,
	.box {
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
	}

	.empty {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		padding: 0.625rem 0.875rem;
		border-radius: 0.875rem;
		background: var(--color-surface-low);
		color: var(--color-text-muted);
		font-size: 0.875rem;
	}

	.empty > :global(svg) {
		flex: none;
	}

	.box {
		padding: 0.875rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}

	.options {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		margin: 0;
		padding: 0;
		border: 0;
	}

	.option {
		display: flex;
		align-items: flex-start;
		gap: 0.625rem;
		padding: 0.375rem 0.5rem;
		border-radius: 0.625rem;
		cursor: pointer;
	}

	.option:hover {
		background: var(--color-primary-tint-subtle);
	}

	.option input {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		margin: 0.125rem 0 0;
		accent-color: var(--color-primary);
	}

	.option strong {
		display: block;
		font-weight: 600;
	}

	.detail {
		display: block;
		color: var(--color-text-muted);
		font-size: 0.875rem;
		line-height: 1.25rem;
	}
</style>
