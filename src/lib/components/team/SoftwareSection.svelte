<!--
	@component
	The team's software of one kind (Docker or code) on the task, like the old frontend's software
	tabs: a row of the software, and the selected one (`?software=`) with what it is, its actions (Run,
	Edit, Delete) and its runs. The list is shared through `TeamState`, so changes show in the section
	navigation as well.
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import type { Snippet } from 'svelte';
	import type {
		HumanReview,
		SoftwareKind,
		SoftwareRunRequest,
		SubmissionDetails,
		TeamSoftwareEntry
	} from '#lib/data/model.ts';
	import Button from '../button/Button.svelte';
	import { deleteIcon, edit, memory } from '../icons/icons.ts';
	import { notify } from '../notification/notifications.svelte.ts';
	import TeamRunsPanel from '../runs/TeamRunsPanel.svelte';
	import Skeleton from '../skeleton/Skeleton.svelte';
	import EditDetailsDialog from './EditDetailsDialog.svelte';
	import FormDialog from './FormDialog.svelte';
	import RunSoftwareDialog from './RunSoftwareDialog.svelte';
	import SubmissionStatus from './SubmissionStatus.svelte';
	import SoftwareFacts from './SoftwareFacts.svelte';
	import HumanReviewForm from './HumanReviewForm.svelte';
	import SoftwareReviews from './SoftwareReviews.svelte';
	import SubmissionPicker from './SubmissionPicker.svelte';
	import { selectedOf, type ReRankingFlags } from './submissions.ts';
	import { getTeamState } from './team-state.svelte.ts';
	import type { TeamRoute } from './team-url.ts';

	let {
		kind,
		route,
		selectedId,
		datasets,
		reviewer = false,
		admin = false,
		taskName = '',
		organizer,
		empty
	}: {
		kind: SoftwareKind;
		/** The page; the selection is added as `?software=`. */
		route: TeamRoute;
		/** The `software` parameter of the URL. */
		selectedId: string | null;
		/** The task's datasets. */
		datasets: readonly { readonly id: string; readonly name: string }[];
		/** The viewer reviews the task's runs. */
		reviewer?: boolean;
		/** The viewer is a TIRA admin. */
		admin?: boolean;
		/** Name of the task, for the status of a code submission. */
		taskName?: string;
		/** The organizer hosting the task. */
		organizer?: { id: string; name: string };
		/** Shown when the team has no software of the kind yet. */
		empty: Snippet;
	} = $props();

	const team = getTeamState();
	const list = $derived(team.softwareOf(kind));
	const software = $derived(list.value?.software ?? []);
	const selected = $derived(selectedOf(software, selectedId));
	const irTask = $derived(team.environment.value?.irTask ?? false);
	const names = $derived(
		new Map<string, string>([
			...(team.docker.value?.software ?? []).map(({ id, name }): [string, string] => [id, name]),
			...(team.code.value?.software ?? []).map(({ id, name }): [string, string] => [id, name]),
			...(team.uploads.value ?? []).map(({ id, name }): [string, string] => [id, name])
		])
	);

	let dialog: 'run' | 'edit' | 'delete' | undefined = $state();

	// Only organizers and admins run a code submission, but everyone sees its status.
	const manager = $derived(reviewer || admin);
	const followed = $derived(kind === 'code');

	const href = (id?: string) => team.href(route, { software: id });

	function open(next: NonNullable<typeof dialog>) {
		// Edit asks whether this is an IR task; runs of re-rankers need their datasets.
		void team.environment.ensure();
		if (next === 'run' && selected?.reRanker) void team.reRankingDatasets.ensure();
		dialog = next;
	}

	async function run(entry: TeamSoftwareEntry, request: SoftwareRunRequest) {
		await team.act((service, submitter) => service.runSoftware(submitter, team.taskId, request));
		dialog = undefined;
		const dataset = datasets.find(({ id }) => id === request.datasetId)?.name;
		// Only names: the values of environment variables are never repeated.
		notify.success({
			title: 'Run started',
			description: `${entry.name} waits for a worker${dataset ? ` to run on ${dataset}` : ''}. Follow it under Jobs.`
		});
		void team.jobs.load();
	}

	async function save(
		entry: TeamSoftwareEntry,
		details: SubmissionDetails & Partial<ReRankingFlags>
	) {
		const update = {
			...details,
			reRanker: details.reRanker ?? entry.reRanker,
			reRankingInput: details.reRankingInput ?? entry.reRankingInput
		};
		await team.act((service, submitter) =>
			service.updateSoftware(submitter, team.taskId, entry.id, update)
		);
		dialog = undefined;
		list.update((value) => ({
			...value,
			software: value.software.map((item) =>
				item.id === entry.id
					? {
							...item,
							name: update.name,
							description: update.description || undefined,
							paperUrl: update.paperUrl || undefined,
							reRanker: update.reRanker,
							reRankingInput: update.reRankingInput
						}
					: item
			)
		}));
		notify.success({ title: 'Software saved', description: `${update.name} has the new details.` });
		void list.load();
	}

	function reviewed(entry: TeamSoftwareEntry, review: HumanReview) {
		list.update((value) => ({
			...value,
			software: value.software.map((item) =>
				item.id === entry.id ? { ...item, humanReview: review } : item
			)
		}));
		// Whether users may run the software also depends on the automatic reviews, which the backend knows.
		void list.load();
	}

	async function remove(entry: TeamSoftwareEntry) {
		await team.act((service, submitter) =>
			service.deleteSoftware(submitter, team.taskId, entry.id)
		);
		dialog = undefined;
		list.update((value) => ({
			...value,
			software: value.software.filter((item) => item.id !== entry.id)
		}));
		notify.success({
			title: 'Software deleted',
			description: `${entry.name} and all its runs are gone.`
		});
		await goto(href(), { reset: false });
	}
</script>

{#if !list.value}
	<div class="placeholder" aria-busy="true">
		<span class="sr-only">Loading your software…</span>
		<Skeleton width="16rem" height="2.25rem" block />
		<Skeleton width="60%" block />
	</div>
{:else if !selected}
	{@render empty()}
{:else}
	{@const entry = selected}
	<SubmissionPicker
		label={kind === 'docker' ? 'Your Docker software' : 'Your code submissions'}
		items={software.map(({ id, name, imported }) => ({
			id,
			name,
			note: imported ? 'imported' : undefined
		}))}
		selectedId={entry.id}
		href={(id) => href(id)}
	/>
	<article class="software" aria-labelledby="software-name">
		<header>
			<h3 id="software-name">
				{followed ? 'Details of Submission ' : ''}{entry.name || entry.id}
			</h3>
			<div class="actions">
				{#if manager || kind !== 'code'}
					<Button
						label={kind === 'code' ? 'Run (admins and organizers)' : 'Run'}
						icon={memory}
						onclick={() => open('run')}
					/>
				{/if}
				<Button label="Edit" icon={edit} variant="outlined" onclick={() => open('edit')} />
				<Button
					label="Delete"
					icon={deleteIcon}
					variant="outlined"
					onclick={() => open('delete')}
				/>
			</div>
		</header>
		<SoftwareFacts software={entry} {names} collapsible={followed} />
	</article>
	{#if followed}
		{#key entry.id}
			<SubmissionStatus
				name={entry.name || entry.id}
				{taskName}
				{organizer}
				onedit={() => open('edit')}
				released={entry.releasedForUsers === true}
				human={entry.humanReview}
				runs={async () =>
					(await team.runService()).listTeamRuns(team.taskId, team.team, {
						kind: 'software',
						softwareId: entry.id
					})}
			/>
		{/key}
	{/if}
	{#if manager}
		{#key entry.id}
			<HumanReviewForm softwareId={entry.id} onsaved={(review) => reviewed(entry, review)} />
		{/key}
		{#key entry.id}<SoftwareReviews softwareId={entry.id} />{/key}
	{/if}
	<section class="runs" aria-labelledby="runs-heading">
		<h3 id="runs-heading">
			{kind === 'code' ? 'Executions of submission' : 'Runs of'}
			{entry.name || entry.id}
		</h3>
		{#key entry.id}
			<TeamRunsPanel
				taskId={team.taskId}
				team={team.team}
				selection={{ kind: 'software', softwareId: entry.id }}
				service={() => team.runService()}
				{datasets}
				{reviewer}
				{admin}
			/>
		{/key}
	</section>

	{#if dialog === 'run'}
		<RunSoftwareDialog
			software={entry}
			{datasets}
			resources={list.value.resources}
			reRankingDatasets={team.reRankingDatasets.value}
			onclose={() => (dialog = undefined)}
			onrun={(request) => run(entry, request)}
		/>
	{:else if dialog === 'edit'}
		<EditDetailsDialog
			title="Edit {entry.name || entry.id}"
			details={{
				name: entry.name,
				description: entry.description ?? '',
				paperUrl: entry.paperUrl ?? ''
			}}
			reRanking={irTask
				? {
						reRankingInput: entry.reRankingInput,
						...(kind === 'docker' ? { reRanker: entry.reRanker } : {})
					}
				: undefined}
			onclose={() => (dialog = undefined)}
			onsave={(details) => save(entry, details)}
		/>
	{:else if dialog === 'delete'}
		<FormDialog
			title="Delete software"
			submitLabel="Delete software"
			submitIcon={deleteIcon}
			danger
			compact
			onclose={() => (dialog = undefined)}
			onsubmit={() => remove(entry)}
		>
			<p class="confirm">
				Delete <strong>{entry.name || entry.id}</strong>? This also deletes
				<strong>all its runs and their evaluations</strong>, also from the evaluations. This cannot
				be undone.
			</p>
			<p class="confirm">
				TIRA refuses to delete software once one of its evaluations was reviewed as valid.
			</p>
		</FormDialog>
	{/if}
{/if}

<style>
	.placeholder {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.software {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 1.25rem 1.375rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1.25rem;
		background: var(--color-surface-raised);
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	h3 {
		margin: 0;
		font-size: 1.125rem;
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.runs {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.confirm {
		margin: 0;
		line-height: 1.5rem;
		overflow-wrap: anywhere;
	}
</style>
