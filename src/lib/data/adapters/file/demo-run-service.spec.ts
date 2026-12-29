import { afterEach, describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { RunRef, TeamRun } from '../../model.ts';
import type { RunService } from '../../run-service.ts';
import { clearReviewStates } from './demo-reviews.ts';
import { createDemoRunService, DEMO_METADATA_NAME } from './demo-run-service.ts';
import { createDemoSessionService } from './demo-session-service.ts';
import { addUploadedRun, addUploadGroup, clearUploads } from './demo-uploads.ts';
import { decodeSnapshot } from './snapshot.ts';

const TASK = {
	id: 'ir-task',
	name: 'IR task',
	type: 'ir',
	organizer: { id: 'webis', name: 'Webis' }
};
const OTHER_TASK = { id: 'pan', name: 'PAN', organizer: { id: 'pan', name: 'PAN' } };
const dataset = (id: string, visibility: string, task: { id: string; name: string } = TASK) => ({
	id,
	name: id,
	task: { id: task.id, name: task.name },
	visibility
});
const PUBLIC_RUN = {
	runId: '2024-01-15-10-20-30',
	team: { id: 'other-team' },
	approach: 'BM25',
	submission: 'software',
	review: 'valid',
	published: true,
	blinded: false,
	ownedByViewer: false,
	scores: { MAP: 0.3 },
	links: {}
};
const PRIVATE_RUN = { ...PUBLIC_RUN, runId: '2024-01-16-00-00-00', published: false };
const UNREVIEWED_RUN = {
	...PUBLIC_RUN,
	runId: '2024-01-17-00-00-00',
	review: 'unreviewed',
	published: false
};

type Viewer = { username: string; teams: string[]; organizerOf: string[]; admin?: boolean };
const MEMBER: Viewer = { username: 'demo-user', teams: ['demo-team'], organizerOf: [] };
const ORGANIZER: Viewer = { username: 'orga', teams: [], organizerOf: ['webis'] };
const STRANGER: Viewer = { username: 'someone', teams: ['other'], organizerOf: [] };

/** `null`: nobody signed in (the file has no viewer). */
function service(viewer: Viewer | null = MEMBER): RunService {
	return createDemoRunService(
		decodeSnapshot(
			{
				version: 1,
				tasks: [TASK, OTHER_TASK],
				datasets: [
					dataset('ir-task-training', 'public'),
					dataset('ir-task-test', 'confidential'),
					dataset('ir-task-validation', 'public'),
					dataset('ir-task-z-extra', 'public'),
					dataset('pan-test', 'confidential', OTHER_TASK)
				],
				leaderboards: [
					{
						datasetId: 'ir-task-training',
						measures: [{ key: 'MAP', label: 'MAP' }],
						entries: [PUBLIC_RUN, PRIVATE_RUN, UNREVIEWED_RUN]
					}
				],
				...(viewer ? { viewer } : {})
			},
			'f.json'
		)
	);
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

const SOFTWARE = { kind: 'software', softwareId: 'bm25' } as const;
const ref = (run: TeamRun): RunRef => ({
	team: run.team.id,
	datasetId: run.datasetId,
	runId: run.runId
});
const REVIEW = {
	noErrors: false,
	outputError: true,
	softwareError: false,
	comment: 'Wrong format'
};

/** The runs of the demo team's software, by dataset. */
async function runsOf(tira: RunService) {
	const { measures, entries } = await tira.listTeamRuns('ir-task', 'demo-team', SOFTWARE);
	const byDataset = (id: string) => {
		const run = entries.find((entry) => entry.datasetId === id);
		if (!run) throw new Error(`no run on ${id}`);
		return run;
	};
	return {
		measures,
		entries,
		training: byDataset('ir-task-training'),
		test: byDataset('ir-task-test'),
		validation: byDataset('ir-task-validation')
	};
}

afterEach(async () => {
	clearReviewStates();
	// The demo session is shared by the tab; sign in again for the next test.
	await createDemoSessionService(undefined).startLogin('demo', 'state');
});

describe('demo run service', () => {
	describe('listTeamRuns', () => {
		it('makes up one run per dataset of the task, the same on every load', async () => {
			const first = await service().listTeamRuns('ir-task', 'demo-team', SOFTWARE);
			const second = await service().listTeamRuns('ir-task', 'demo-team', SOFTWARE);

			expect(second).toEqual(first);
			expect(first.entries).toHaveLength(3);
			expect(new Set(first.entries.map((run) => run.datasetId))).toEqual(
				new Set(['ir-task-training', 'ir-task-test', 'ir-task-validation'])
			);
			// Newest first, run IDs are timestamps like TIRA's.
			const ids = first.entries.map((run) => run.runId);
			expect(ids).toEqual([...ids].sort().reverse());
			expect(ids.every((id) => /^\d{4}(-\d{2}){5}$/.test(id))).toBe(true);
		});

		it('takes the measures of the leaderboard, or the usual ones of the task type', async () => {
			const { measures, training, validation } = await runsOf(service());

			expect(measures.map((measure) => measure.key)).toEqual(['MAP', 'nDCG@10', 'RR']);
			expect(Object.keys(training.scores)).toEqual(['MAP']);
			expect(validation.scores['nDCG@10']).toBeGreaterThanOrEqual(0.2);
			expect(validation.scores['nDCG@10']).toBeLessThanOrEqual(0.8);
		});

		it('blinds runs on confidential data and hides their scores from the team', async () => {
			const { test, training } = await runsOf(service());

			expect(test).toMatchObject({ blinded: true, published: false, scores: {} });
			expect(training).toMatchObject({
				review: 'valid',
				published: true,
				ownedByViewer: true,
				submission: 'software',
				approach: 'bm25'
			});
		});

		it('shows the organizers the scores of blinded runs', async () => {
			const { entries } = await service(ORGANIZER).listTeamRuns('ir-task', 'demo-team', SOFTWARE);

			expect(entries.every((run) => Object.keys(run.scores).length > 0)).toBe(true);
			expect(entries.every((run) => !run.ownedByViewer)).toBe(true);
		});

		it('lists an upload group, and all uploads of the team', async () => {
			const tira = service();

			const all = await tira.listTeamRuns('ir-task', 'demo-team', { kind: 'all-uploads' });
			const group = await tira.listTeamRuns('ir-task', 'demo-team', {
				kind: 'upload-group',
				groupId: 'g1'
			});
			const allAgain = await tira.listTeamRuns('ir-task', 'demo-team', { kind: 'all-uploads' });

			expect(all.entries).toHaveLength(3);
			expect(group.entries.every((run) => run.submission === 'upload')).toBe(true);
			expect(allAgain.entries).toHaveLength(6);
		});

		it('rejects guests, other users and unknown tasks', async () => {
			expect(
				(await rejection(service(null).listTeamRuns('ir-task', 'demo-team', SOFTWARE))).kind
			).toBe('unauthorized');
			expect(
				(await rejection(service(STRANGER).listTeamRuns('ir-task', 'demo-team', SOFTWARE))).kind
			).toBe('forbidden');
			expect((await rejection(service().listTeamRuns('nope', 'demo-team', SOFTWARE))).kind).toBe(
				'not-found'
			);
		});

		it('follows signing out of the demo session', async () => {
			await createDemoSessionService(undefined).logout();

			expect((await rejection(service().listTeamRuns('ir-task', 'demo-team', SOFTWARE))).kind).toBe(
				'unauthorized'
			);
		});
	});

	describe('runs of other teams', () => {
		it('are not found with the wrong team or dataset', async () => {
			const tira = service();
			const { training } = await runsOf(tira);

			expect((await rejection(tira.inspectRun({ ...ref(training), team: 'other' }))).kind).toBe(
				'not-found'
			);
			expect(
				(await rejection(tira.deleteRun({ ...ref(training), datasetId: 'ir-task-test' }))).kind
			).toBe('not-found');
		});
	});

	describe('inspectRun', () => {
		it('shows the team the output of its unblinded run', async () => {
			const tira = service();
			const { training } = await runsOf(tira);

			const inspection = await tira.inspectRun(ref(training));

			expect(inspection.review).toMatchObject({ state: 'valid', published: true, blinded: false });
			expect(inspection.files.length).toBeGreaterThan(0);
			expect(inspection.stdout).toContain('bm25');
			expect(inspection.tiraLog).toBeUndefined();
			expect(inspection.runtime.time).toMatch(/^\d+s$/);
		});

		it('hides the output of a blinded run on confidential data from the team only', async () => {
			const tira = service();
			const { test } = await runsOf(tira);

			const hidden = await tira.inspectRun(ref(test));
			expect(hidden).toMatchObject({ files: [], stdout: undefined, stderr: undefined });

			const organizerView = service(ORGANIZER);
			const { entries } = await organizerView.listTeamRuns('ir-task', 'demo-team', SOFTWARE);
			const run = entries.find((entry) => entry.datasetId === 'ir-task-test');
			const visible = await organizerView.inspectRun(ref(run!));
			expect(visible.stdout).toBeDefined();
			expect(visible.tiraLog).toBeDefined();
		});
	});

	describe('reviews and flags', () => {
		it('lets organizers review, publish and blind', async () => {
			const tira = service(ORGANIZER);
			const { validation } = await runsOf(tira);

			await tira.saveReview(ref(validation), REVIEW);
			await tira.setPublished(ref(validation), true);
			await tira.setBlinded(ref(validation), true);

			expect((await tira.inspectRun(ref(validation))).review).toMatchObject({
				state: 'invalid',
				noErrors: false,
				invalidOutput: true,
				hasErrorOutput: true,
				otherErrors: false,
				comment: 'Wrong format',
				published: true,
				blinded: true,
				reviewer: 'orga'
			});
			const { validation: listed } = await runsOf(tira);
			expect(listed).toMatchObject({
				review: 'invalid',
				published: true,
				blinded: true,
				reviewComment: 'Wrong format'
			});
		});

		it('does not let the team publish, review or blind its runs', async () => {
			const tira = service();
			const { validation } = await runsOf(tira);

			expect((await rejection(tira.setPublished(ref(validation), true))).kind).toBe('forbidden');
			expect((await rejection(tira.saveReview(ref(validation), REVIEW))).kind).toBe('forbidden');
			expect((await rejection(tira.setBlinded(ref(validation), true))).kind).toBe('forbidden');
			expect((await runsOf(tira)).validation.published).toBe(false);
		});

		it('refuses a contradictory review', async () => {
			const tira = service(ORGANIZER);
			const { validation } = await runsOf(tira);

			const error = await rejection(
				tira.saveReview(ref(validation), { ...REVIEW, noErrors: true })
			);
			expect(error.kind).toBe('invalid-data');
		});
	});

	describe('evaluations', () => {
		it('starts evaluations until six exist', async () => {
			const tira = service();
			const { validation } = await runsOf(tira);

			expect(await tira.listEvaluations(ref(validation))).toHaveLength(1);
			for (let i = 0; i < 5; i += 1) await tira.evaluateRun(ref(validation));
			const evaluations = await tira.listEvaluations(ref(validation));

			expect(evaluations).toHaveLength(6);
			expect(evaluations.at(-1)).toBe(`${validation.runId}-evaluation-6`);
			const error = await rejection(tira.evaluateRun(ref(validation)));
			expect(error.kind).toBe('forbidden');
			expect(error.message).toContain('more than five');
		});
	});

	describe('deleteRun', () => {
		it('deletes an unpublished run that is not valid', async () => {
			const tira = service();
			const { validation } = await runsOf(tira);

			await tira.deleteRun(ref(validation));

			const { entries } = await tira.listTeamRuns('ir-task', 'demo-team', SOFTWARE);
			expect(entries.map((run) => run.runId)).not.toContain(validation.runId);
			expect((await rejection(tira.inspectRun(ref(validation)))).kind).toBe('not-found');
		});

		it('refuses published and valid runs', async () => {
			const tira = service();
			const { training } = await runsOf(tira);

			expect((await rejection(tira.deleteRun(ref(training)))).message).toContain(
				'cannot be deleted'
			);
		});
	});

	describe('getRunDetails', () => {
		it('has the reproduction commands of software runs', async () => {
			const tira = service();
			const { validation } = await runsOf(tira);

			const details = await tira.getRunDetails('ir-task', ref(validation));

			expect(details?.commands.map((command) => command.id)).toEqual([
				'tira-run-export',
				'tira-run',
				'python'
			]);
			expect(details?.commands[1].command).toContain("--approach 'ir-task/demo-team/bm25'");
			expect(details?.bibtex).toContain('@Comment');
		});

		it('has no commands for uploads', async () => {
			const tira = service();
			const { entries } = await tira.listTeamRuns('ir-task', 'demo-team', { kind: 'all-uploads' });

			expect((await tira.getRunDetails('ir-task', ref(entries[0])))?.commands).toEqual([]);
		});

		it('shows published runs of the leaderboards to everyone, other runs only to their team', async () => {
			const guest = service(null);

			expect(
				await guest.getRunDetails('ir-task', { team: 'other-team', runId: PUBLIC_RUN.runId })
			).toBeDefined();
			expect(
				await guest.getRunDetails('ir-task', { team: 'other-team', runId: PRIVATE_RUN.runId })
			).toBeUndefined();
		});

		it('rejects unknown runs', async () => {
			expect(
				(await rejection(service().getRunDetails('ir-task', { team: 'x', runId: 'nope' }))).kind
			).toBe('not-found');
		});
	});

	describe('getRunMetadata', () => {
		it('has one ir_metadata document for software runs of IR tasks', async () => {
			const tira = service();
			const { validation } = await runsOf(tira);

			expect(validation.metadataNames).toEqual([DEMO_METADATA_NAME]);
			expect(validation.reviewComment).toBeUndefined();
			const metadata = await tira.getRunMetadata(
				'ir-task',
				ref(validation),
				validation.metadataNames[0]
			);

			expect(metadata?.fields).toMatchObject({ method: { name: 'bm25' } });
			expect(metadata?.raw).toContain('name: bm25');
			expect(await tira.getRunMetadata('ir-task', ref(validation), 'other.yml')).toBeUndefined();
		});

		it('is also there for public leaderboard runs', async () => {
			const metadata = await service(null).getRunMetadata(
				'ir-task',
				{ team: 'other-team', datasetId: 'ir-task-training', runId: PUBLIC_RUN.runId },
				DEMO_METADATA_NAME
			);

			expect(metadata?.fields).toMatchObject({ method: { name: 'BM25' } });
		});
	});

	it('has no comparison page', () => {
		expect(service().getComparisonUrl('ir-task', ['a', 'b'])).toBeUndefined();
	});

	describe('runs of the leaderboards', () => {
		const ref: RunRef = {
			team: 'other-team',
			datasetId: 'ir-task-training',
			runId: PUBLIC_RUN.runId
		};

		it('can be inspected and reviewed by organizers, as on the leaderboard', async () => {
			const runs = service(ORGANIZER);

			expect((await runs.inspectRun(ref)).review).toMatchObject({
				state: 'valid',
				published: true
			});
			await runs.saveReview(ref, {
				noErrors: false,
				outputError: true,
				softwareError: false,
				comment: 'No run.txt'
			});
			expect((await runs.inspectRun(ref)).review).toMatchObject({
				state: 'invalid',
				comment: 'No run.txt',
				reviewer: 'orga'
			});
		});

		it('stay closed to users of other teams', async () => {
			await expect(service(STRANGER).inspectRun(ref)).rejects.toMatchObject({ kind: 'forbidden' });
		});

		it('are not found on another dataset', async () => {
			await expect(
				service(ORGANIZER).inspectRun({ ...ref, datasetId: 'ir-task-validation' })
			).rejects.toBeInstanceOf(DataSourceError);
		});
	});

	describe('listUnreviewedRuns', () => {
		it("lists the leaderboard's runs that wait for a review, until they are reviewed", async () => {
			const tira = service(ORGANIZER);
			const waiting = await tira.listUnreviewedRuns('ir-task', 'ir-task-training');
			expect(waiting.map((run) => run.runId)).toEqual([UNREVIEWED_RUN.runId]);

			await tira.saveReview(
				{ team: 'other-team', datasetId: 'ir-task-training', runId: UNREVIEWED_RUN.runId },
				REVIEW
			);

			expect(await tira.listUnreviewedRuns('ir-task', 'ir-task-training')).toEqual([]);
			expect(await tira.listUnreviewedRuns('ir-task', 'ir-task-test')).toEqual([]);
		});

		it('is for organizers of the task only', async () => {
			expect(
				(await rejection(service().listUnreviewedRuns('ir-task', 'ir-task-training'))).kind
			).toBe('forbidden');
			expect(
				(await rejection(service(null).listUnreviewedRuns('ir-task', 'ir-task-training'))).kind
			).toBe('unauthorized');
			expect(
				(await rejection(service(ORGANIZER).listUnreviewedRuns('ir-task', 'pan-test'))).kind
			).toBe('not-found');
		});
	});

	it('lists the runs uploaded with the submit wizard in their group', async () => {
		const tira = service();
		const { id } = addUploadGroup('ir-task', 'demo-team', { name: 'BM25' });
		const upload = (datasetId: string) =>
			addUploadedRun('ir-task', 'demo-team', { groupId: id, datasetId });
		const datasets = async () =>
			(
				await tira.listTeamRuns('ir-task', 'demo-team', { kind: 'upload-group', groupId: id })
			).entries.map(({ datasetId }) => datasetId);

		expect(await datasets()).toEqual([]);
		upload('ir-task-training');
		upload('ir-task-test');
		upload('ir-task-test');
		expect((await datasets()).sort()).toEqual(['ir-task-test', 'ir-task-test', 'ir-task-training']);
		expect(await datasets()).toHaveLength(3);
		clearUploads();
	});
});
