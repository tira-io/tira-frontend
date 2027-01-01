<!--
	@component
	The human review of a software, for TIRA admins: whether the code and the execution are fine, and
	what the team is told. Approving both releases the software for users; rejecting one blocks it.
-->
<script lang="ts">
	import Button from '#lib/components/button/Button.svelte';
	import SelectField from '#lib/components/form/SelectField.svelte';
	import TextAreaField from '#lib/components/form/TextAreaField.svelte';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import { getSoftwareReviewService } from '#lib/data/index.ts';
	import type { HumanReview, HumanReviewStatus, SoftwareId } from '#lib/data/model.ts';
	import { describeFailure } from '../admin/failure.ts';

	let {
		softwareId,
		onsaved
	}: {
		softwareId: SoftwareId;
		/** Called with what the backend stored, so the page can show the new status. */
		onsaved?: (review: HumanReview) => void;
	} = $props();

	const OPTIONS: { value: HumanReviewStatus; label: string }[] = [
		{ value: 'pending', label: 'Pending' },
		{ value: 'approved', label: 'Approved' },
		{ value: 'rejected', label: 'Rejected' }
	];

	let loaded = $state(false);
	let failure = $state('');
	let saving = $state(false);
	let code = $state<string>('pending');
	let execution = $state<string>('pending');
	let comment = $state('');

	/** The review is fetched whenever the box is opened, so it shows what is stored now. */
	async function load() {
		loaded = false;
		failure = '';
		try {
			apply(await (await getSoftwareReviewService()).getHumanReview(softwareId));
			loaded = true;
		} catch (reason) {
			failure = describeFailure(reason);
		}
	}

	function apply(review: HumanReview) {
		code = review.code;
		execution = review.execution;
		comment = review.comment;
	}

	async function save() {
		saving = true;
		try {
			const stored = await (
				await getSoftwareReviewService()
			).setHumanReview(softwareId, {
				code: code as HumanReviewStatus,
				execution: execution as HumanReviewStatus,
				comment
			});
			apply(stored);
			onsaved?.(stored);
			notify.success({ title: 'Review saved', description: 'The team sees the new status.' });
		} catch (reason) {
			notify.error({
				title: 'The review could not be saved',
				description: describeFailure(reason)
			});
		} finally {
			saving = false;
		}
	}
</script>

<details ontoggle={(event) => event.currentTarget.open && void load()}>
	<summary>Add review for the Submission (Organizers only)</summary>
	{#if failure}
		<p class="muted" role="alert">{failure}</p>
	{:else if !loaded}
		<p class="muted">Loading…</p>
	{:else}
		<form
			onsubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<div class="choices">
				<SelectField label="Code review" options={OPTIONS} bind:value={code} />
				<SelectField label="Execution review" options={OPTIONS} bind:value={execution} />
			</div>
			<TextAreaField
				label="Comment for the team"
				bind:value={comment}
				help="Shown to the team with the status of the submission."
			/>
			<div class="actions">
				<Button label={saving ? 'Saving…' : 'Save review'} disabled={saving} onclick={save} />
			</div>
		</form>
	{/if}
</details>

<style>
	details {
		padding: 1.25rem 1.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
	}

	summary {
		cursor: pointer;
		font-size: 1.125rem;
		font-weight: 600;
	}

	p {
		margin: 1rem 0 0;
	}

	form {
		display: grid;
		margin-top: 1rem;
		gap: 1rem;
	}

	.choices {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: 1rem;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
	}

	.muted {
		color: var(--color-text-muted);
	}
</style>
