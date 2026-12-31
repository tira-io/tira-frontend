<!--
	What the team gave when it registered, with the links to add members and to change it.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import AdminSection from '#lib/components/admin/AdminSection.svelte';
	import Button from '#lib/components/button/Button.svelte';
	import { edit } from '#lib/components/icons/icons.ts';
	import { notify } from '#lib/components/notification/notifications.svelte.ts';
	import EditRegistrationDialog from '#lib/components/team/EditRegistrationDialog.svelte';
	import { getTeamState } from '#lib/components/team/team-state.svelte.ts';
	import type { TeamDetails } from '#lib/data/model.ts';

	const team = getTeamState();
	onMount(() => void team.details.ensure());

	let editing = $state(false);

	const rows = $derived.by(() => {
		const details = team.details.value;
		if (!details) return [];
		const facts: [string, string][] = [
			['Internal team name', details.id],
			['Team Name', details.name],
			['Email', details.email],
			['Affiliation', details.affiliation],
			['Country', details.country],
			['I am', details.employment],
			['I participate for', details.participation],
			['Name of your supervisor', details.instructorName],
			['Email of your instructor', details.instructorEmail],
			['Further team members', details.members],
			['Other questions', details.questions]
		];
		return facts.filter(([, value]) => value);
	});

	async function save(changed: Omit<TeamDetails, 'id'>) {
		await team.updateDetails(changed);
		editing = false;
		notify.success({ title: 'Registration saved', description: 'Your changes are stored.' });
	}
</script>

<AdminSection title="Your Registration" resource={team.details}>
	{#snippet actions()}
		<a href="https://forum.tira.io/g/tira_vm_{encodeURIComponent(team.team)}">Add members</a>
		{#if team.details.value}
			<Button label="Edit" icon={edit} variant="outlined" onclick={() => (editing = true)} />
		{/if}
	{/snippet}
	{#if team.details.value}
		<dl>
			{#each rows as [label, value] (label)}
				<dt>{label}</dt>
				<dd>{value}</dd>
			{/each}
		</dl>
	{:else if team.details.status.kind === 'ready'}
		<p class="empty">There is no registration of your team to show.</p>
	{/if}
</AdminSection>

{#if editing && team.details.value}
	<EditRegistrationDialog
		details={team.details.value}
		onclose={() => (editing = false)}
		onsave={save}
	/>
{/if}

<style>
	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 0.5rem 1.5rem;
		margin: 0;
	}

	dt {
		color: var(--color-text-muted);
	}

	dd {
		margin: 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.empty {
		color: var(--color-text-muted);
	}
</style>
