import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminService } from '../../admin-service.ts';
import { DataSourceError } from '../../errors.ts';
import type { DatasetSettings } from '../../model.ts';
import { createDemoAdminService } from './demo-admin-service.ts';
import { clearReviewStates, recordReviewState } from './demo-reviews.ts';
import { createDemoSessionService } from './demo-session-service.ts';
import { decodeSnapshot } from './snapshot.ts';

const TASK = {
	id: 'pan-2025',
	name: 'PAN 2025',
	organizer: { id: 'pan', name: 'PAN' },
	submissionCount: 3
};
const TEST_DATASET = {
	id: 'pan-2025-test',
	name: 'PAN test',
	task: { id: 'pan-2025', name: 'PAN 2025' },
	visibility: 'confidential'
};
const TRAINING_DATASET = {
	id: 'pan-2025-training',
	name: 'PAN training',
	task: { id: 'pan-2025', name: 'PAN 2025' },
	visibility: 'public'
};
const VIEWER = { username: 'demo-user', teams: ['demo-team'], organizerOf: ['pan'] };

function snapshot(viewer: unknown = VIEWER) {
	return decodeSnapshot(
		{
			version: 1,
			tasks: [TASK],
			datasets: [TEST_DATASET, TRAINING_DATASET],
			leaderboards: [
				{
					datasetId: 'pan-2025-training',
					measures: [{ key: 'f1', label: 'F1' }],
					entries: ['valid', 'unreviewed', 'unreviewed'].map((review, index) => ({
						runId: `2025-01-0${index + 1}-00-00-00`,
						team: { id: `team-${index}` },
						submission: 'software',
						review,
						published: false,
						blinded: false,
						ownedByViewer: false,
						scores: {},
						links: {}
					}))
				}
			],
			...(viewer ? { viewer } : {})
		},
		'f.json'
	);
}

function service(): AdminService {
	return createDemoAdminService(snapshot());
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

/** Settings of a new dataset, as the Admin area's form sends them. */
function newDataset(overrides: Partial<DatasetSettings> = {}): DatasetSettings {
	return {
		id: '',
		name: 'Touché: Image Retrieval',
		taskId: '',
		split: 'test',
		description: '',
		confidential: true,
		visibleToParticipants: true,
		leaderboardPublic: false,
		autoUnblindRuns: false,
		autoUnblindEvaluations: false,
		uploadName: 'run.txt',
		format: [],
		formatConfiguration: '',
		truthFormat: [],
		truthFormatConfiguration: '',
		irDatasetsId: '',
		chatnoirId: '',
		irDatasetsImport: { image: '', command: '', truthCommand: '' },
		evaluator: { kind: 'none' },
		...overrides
	};
}

afterEach(async () => {
	clearReviewStates();
	// Signing out is module state shared by the demo services; sign in again for the next test.
	await createDemoSessionService(undefined).startLogin('/');
	vi.useRealTimers();
});

describe('demo admin service', () => {
	describe('tasks', () => {
		it('starts from the task in the data file', async () => {
			expect(await service().getTaskSettings('pan-2025')).toMatchObject({
				id: 'pan-2025',
				name: 'PAN 2025',
				organizerId: 'pan',
				type: 'standard',
				allowedTeams: [],
				advanced: {}
			});
		});

		it('keeps an updated task', async () => {
			const tira = service();
			const task = await tira.getTaskSettings('pan-2025');

			await tira.updateTask({ ...task, name: 'PAN 2026', allowedTeams: ['team-a'] });

			expect(await tira.getTaskSettings('pan-2025')).toMatchObject({
				name: 'PAN 2026',
				allowedTeams: ['team-a']
			});
		});

		it('creates a task for the organizer', async () => {
			const tira = service();
			const task = await tira.getTaskSettings('pan-2025');

			expect(await tira.createTask('webis', { ...task, id: 'new-task', name: 'New' })).toBe(
				'new-task'
			);
			expect(await tira.getTaskSettings('new-task')).toMatchObject({
				id: 'new-task',
				name: 'New',
				organizerId: 'webis'
			});
		});

		it('rejects a task that exists already, or does not exist yet', async () => {
			const tira = service();
			const task = await tira.getTaskSettings('pan-2025');

			expect((await rejection(tira.createTask('pan', task))).kind).toBe('server');
			expect((await rejection(tira.updateTask({ ...task, id: 'missing' }))).kind).toBe('not-found');
			expect((await rejection(tira.getTaskSettings('missing'))).kind).toBe('not-found');
		});

		it.each([
			['without name', { name: '  ' }],
			['without ID', { id: ' ' }]
		])('rejects a task %s as invalid data', async (_, change) => {
			const tira = service();
			const task = await tira.getTaskSettings('pan-2025');

			expect((await rejection(tira.createTask('pan', { ...task, ...change }))).kind).toBe(
				'invalid-data'
			);
			expect((await rejection(tira.updateTask({ ...task, ...change }))).kind).toBe('invalid-data');
			expect((await tira.getTaskSettings('pan-2025')).name).toBe('PAN 2025');
		});
	});

	describe('datasets', () => {
		it('starts from the datasets in the data file', async () => {
			const tira = service();

			expect(await tira.listDatasets('pan-2025')).toEqual([
				{
					id: 'pan-2025-test',
					name: 'PAN test',
					split: 'test',
					confidential: true,
					leaderboardPublic: false
				},
				{
					id: 'pan-2025-training',
					name: 'PAN training',
					split: 'training',
					confidential: false,
					leaderboardPublic: true
				}
			]);
			expect(await tira.getDatasetSettings('pan-2025-test')).toMatchObject({
				taskId: 'pan-2025',
				evaluator: { kind: 'none' },
				hasData: false
			});
		});

		it('creates, updates, fills and deletes a dataset', async () => {
			const tira = service();

			const id = await tira.createDataset('pan-2025', newDataset(), { kind: 'later' });
			expect(id).toBe('touche-image-retrieval-20250101-test');
			expect(await tira.getDatasetSettings(id)).toMatchObject({
				id,
				taskId: 'pan-2025',
				name: 'Touché: Image Retrieval',
				hasData: false
			});
			expect((await tira.listDatasets('pan-2025')).map((dataset) => dataset.id)).toContain(id);

			const created = await tira.getDatasetSettings(id);
			await tira.updateDataset({ ...created, leaderboardPublic: true, uploadName: 'out.jsonl' });
			expect(await tira.getDatasetSettings(id)).toMatchObject({
				leaderboardPublic: true,
				uploadName: 'out.jsonl'
			});

			await tira.uploadDatasetFile('pan-2025', id, 'inputs', new Blob(['data']));
			expect((await tira.getDatasetSettings(id)).hasData).toBe(true);

			await tira.deleteDataset(id);
			expect((await tira.listDatasets('pan-2025')).map((dataset) => dataset.id)).not.toContain(id);
			expect((await rejection(tira.getDatasetSettings(id))).kind).toBe('not-found');
			expect((await rejection(tira.deleteDataset(id))).kind).toBe('not-found');
			expect((await rejection(tira.updateDataset(created))).kind).toBe('not-found');
		});

		it('builds the ID from the given prefix and keeps IDs unique', async () => {
			const tira = service();
			const settings = newDataset({ id: 'pan-2025', split: 'training' });

			expect(await tira.createDataset('pan-2025', settings, { kind: 'later' })).toBe(
				'pan-2025-20250101-training'
			);
			expect(await tira.createDataset('pan-2025', settings, { kind: 'later' })).toBe(
				'pan-2025-20250101_0-training'
			);
		});

		it('rejects invalid data', async () => {
			const tira = service();

			expect(
				(
					await rejection(
						tira.createDataset('pan-2025', newDataset({ name: ' ' }), { kind: 'later' })
					)
				).kind
			).toBe('invalid-data');
			expect(
				(await rejection(tira.uploadDatasetFile('pan-2025', 'pan-2025-test', 'truths', new Blob())))
					.kind
			).toBe('invalid-data');
			expect((await tira.getDatasetSettings('pan-2025-test')).hasData).toBe(false);
		});

		it('keeps changes per service, not in the data file', async () => {
			const first = service();
			await first.deleteDataset('pan-2025-test');

			expect(await service().getDatasetSettings('pan-2025-test')).toMatchObject({
				id: 'pan-2025-test'
			});
		});

		it('builds a download link that leaves nothing to the network', () => {
			expect(
				service().getDatasetDownloadUrl({ id: 'pan-2025-test', split: 'test' }, 'truths')
			).toBe('#demo-download-truths-pan-2025-test');
		});
	});

	describe('signed out', () => {
		const calls: [string, (tira: AdminService) => Promise<unknown>][] = [
			['getTaskSettings', (tira) => tira.getTaskSettings('pan-2025')],
			['listDatasets', (tira) => tira.listDatasets('pan-2025')],
			['getDatasetSettings', (tira) => tira.getDatasetSettings('pan-2025-test')],
			['createDataset', (tira) => tira.createDataset('pan-2025', newDataset(), { kind: 'later' })],
			['deleteDataset', (tira) => tira.deleteDataset('pan-2025-test')],
			['listMissingReviews', (tira) => tira.listMissingReviews('pan-2025')],
			['listRegisteredTeams', (tira) => tira.listRegisteredTeams('pan-2025')],
			['listRunningJobs', (tira) => tira.listRunningJobs('pan-2025')],
			['listWorkers', (tira) => tira.listWorkers()]
		];

		it.each(calls)('%s rejects after the demo user signed out', async (_, call) => {
			const tira = service();
			await createDemoSessionService(undefined).logout();

			expect((await rejection(call(tira))).kind).toBe('unauthorized');
		});

		it.each(calls)('%s rejects if the data file has no viewer', async (_, call) => {
			expect((await rejection(call(createDemoAdminService(snapshot(null))))).kind).toBe(
				'unauthorized'
			);
		});

		it('keeps the data while signed out', async () => {
			const tira = service();
			await createDemoSessionService(undefined).logout();
			await rejection(tira.deleteDataset('pan-2025-test'));
			await createDemoSessionService(undefined).startLogin('/');

			expect((await tira.getDatasetSettings('pan-2025-test')).id).toBe('pan-2025-test');
		});
	});

	describe('overviews', () => {
		async function overviews(tira: AdminService) {
			return {
				missingReviews: await tira.listMissingReviews('pan-2025'),
				teams: await tira.listRegisteredTeams('pan-2025'),
				software: await tira.listTeamSoftware('pan-2025'),
				executions: await tira.listSoftwareExecutions('pan-2025'),
				jobs: await tira.listRunningJobs('pan-2025'),
				workers: await tira.listWorkers()
			};
		}

		it('are made up the same way on every load', async () => {
			vi.useFakeTimers({ now: new Date('2025-06-01T12:00:00Z'), toFake: ['Date'] });

			expect(await overviews(service())).toEqual(await overviews(service()));
		});

		it('are not empty for a task with datasets', async () => {
			const result = await overviews(service());

			expect(result.teams.length).toBeGreaterThanOrEqual(3);
			expect(result.software.length).toBe(result.teams.length);
			expect(result.executions.length).toBeGreaterThanOrEqual(result.teams.length);
			expect(result.jobs.map((job) => job.state)).toEqual(['running', 'scheduled']);
			expect(result.workers.length).toBeGreaterThan(0);
			// The runs of the file's leaderboards that are not reviewed.
			expect(result.missingReviews).toEqual([
				{ datasetId: 'pan-2025-training', unreviewed: 2, submissions: 3 }
			]);
			for (const team of result.teams) {
				expect(team.reviewed + team.unreviewed).toBe(team.total);
			}
		});

		it('count a review saved in the demo', async () => {
			recordReviewState('pan-2025-training', 'team-1', '2025-01-02-00-00-00', 'valid');

			expect(await service().listMissingReviews('pan-2025')).toEqual([
				{ datasetId: 'pan-2025-training', unreviewed: 1, submissions: 3 }
			]);
		});

		it('list no jobs for a task without datasets', async () => {
			const tira = service();
			await tira.deleteDataset('pan-2025-test');
			await tira.deleteDataset('pan-2025-training');

			expect(await tira.listRunningJobs('pan-2025')).toEqual([]);
			expect(await tira.listMissingReviews('pan-2025')).toEqual([]);
		});
	});
});
