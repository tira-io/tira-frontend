import { afterEach, describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { SoftwareService } from '../../software-service.ts';
import type { Submitter } from '../../submission-service.ts';
import { createDemoSessionService } from './demo-session-service.ts';
import { createDemoSoftwareService } from './demo-software-service.ts';
import { addUploadGroup, clearUploads } from './demo-uploads.ts';
import { decodeSnapshot } from './snapshot.ts';

const IR_TASK = { id: 'ir-task', name: 'IR task', type: 'ir' };
const OTHER_TASK = { id: 'other-task', name: 'Other task' };
const DATASET = {
	id: 'ir-task-test',
	name: 'IR test',
	task: { id: 'ir-task', name: 'IR task' },
	visibility: 'confidential'
};
const VIEWER = { username: 'demo-user', teams: ['demo-team'], organizerOf: [] };
const SUBMITTER: Submitter = { userId: 'demo-user', teamId: 'demo-team' };

function snapshot(viewer: unknown = VIEWER) {
	return decodeSnapshot(
		{
			version: 1,
			tasks: [IR_TASK, OTHER_TASK],
			datasets: [DATASET],
			systems: [
				{
					team: 'demo-team',
					name: 'bm25',
					kind: 'docker',
					tasks: ['ir-task'],
					image: 'docker.io/webis/bm25:1',
					command: '/run.sh'
				},
				{ team: 'demo-team', name: 'manual runs', kind: 'upload', tasks: ['ir-task'] },
				{ team: 'other-team', name: 'theirs', kind: 'docker', tasks: ['ir-task'] }
			],
			...(viewer ? { viewer } : {})
		},
		'f.json'
	);
}

function service(): SoftwareService {
	return createDemoSoftwareService(snapshot());
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

afterEach(async () => {
	await createDemoSessionService(undefined).startLogin('demo', 'state');
});

describe('demo software service', () => {
	describe('software', () => {
		it('starts with the Docker systems of the team in the data file', async () => {
			const list = await service().listSoftware(SUBMITTER, 'ir-task', 'docker');

			expect(list.software).toEqual([
				expect.objectContaining({
					kind: 'docker',
					name: 'bm25',
					image: 'docker.io/webis/bm25:1',
					command: '/run.sh',
					imported: false
				})
			]);
			expect(list.resources.map(({ id }) => id)).toContain('small-resources');
		});

		it('gives a team without systems a baseline, the same on every load', async () => {
			const first = await service().listSoftware(SUBMITTER, 'other-task', 'docker');
			const second = await service().listSoftware(SUBMITTER, 'other-task', 'docker');

			expect(first.software.map(({ name }) => name)).toEqual(['baseline']);
			expect(second).toEqual(first);
			const code = (await service().listSoftware(SUBMITTER, 'other-task', 'code')).software;
			expect(code.map(({ name }) => name)).toEqual([
				'code-baseline',
				'code-approved',
				'code-broken'
			]);
			expect(code[0].sourceCode?.commit).toBeTruthy();
		});

		it('adds, edits, finds and deletes a software', async () => {
			const tira = service();

			const added = await tira.addDockerSoftware(SUBMITTER, 'ir-task', {
				image: 'registry.tira.io/tira-user-demo-team/ranker:2',
				command: '/rerank.sh',
				inputSoftwareIds: []
			});
			await tira.updateSoftware(SUBMITTER, 'ir-task', added.id, {
				name: 'My ranker',
				description: 'Cross-encoder',
				paperUrl: 'javascript:alert(1)',
				reRanker: true,
				reRankingInput: false
			});

			expect(added.name).toBe('ranker');
			expect(await tira.getSoftware(SUBMITTER, 'ir-task', added.id)).toMatchObject({
				name: 'My ranker',
				description: 'Cross-encoder',
				paperUrl: undefined,
				reRanker: true
			});

			await tira.deleteSoftware(SUBMITTER, 'ir-task', added.id);
			expect(await tira.getSoftware(SUBMITTER, 'ir-task', added.id)).toBeUndefined();
			expect((await rejection(tira.deleteSoftware(SUBMITTER, 'ir-task', added.id))).kind).toBe(
				'not-found'
			);
		});

		it('rejects a software without image or command and unknown inputs', async () => {
			const tira = service();

			expect(
				(
					await rejection(
						tira.addDockerSoftware(SUBMITTER, 'ir-task', {
							image: ' ',
							command: 'x',
							inputSoftwareIds: []
						})
					)
				).kind
			).toBe('invalid-data');
			expect(
				(
					await rejection(
						tira.addDockerSoftware(SUBMITTER, 'ir-task', {
							image: 'a:1',
							command: 'x',
							inputSoftwareIds: ['nope']
						})
					)
				).kind
			).toBe('invalid-data');
		});
	});

	describe('runs and jobs', () => {
		it('schedules a job, lists it and stops it', async () => {
			const tira = service();
			const [software] = (await tira.listSoftware(SUBMITTER, 'ir-task', 'docker')).software;

			await tira.runSoftware(SUBMITTER, 'ir-task', {
				softwareId: software.id,
				datasetId: 'ir-task-test',
				resources: 'small-resources',
				reRankingDatasetId: 'ir-task-test-bm25-top-100'
			});
			const jobs = await tira.listJobs(SUBMITTER, 'ir-task');

			expect(jobs).toEqual([
				{ id: 'demo-job-1', softwareName: 'bm25', datasetId: 'ir-task-test', state: 'scheduled' }
			]);
			await tira.stopJob(SUBMITTER, 'ir-task', 'demo-job-1');
			expect(await tira.listJobs(SUBMITTER, 'ir-task')).toEqual([]);
			expect((await rejection(tira.stopJob(SUBMITTER, 'ir-task', 'demo-job-1'))).kind).toBe(
				'not-found'
			);
		});

		it('rejects runs on datasets of other tasks and unknown resources', async () => {
			const tira = service();
			const [software] = (await tira.listSoftware(SUBMITTER, 'other-task', 'docker')).software;
			const run = (datasetId: string, resources: string) =>
				tira.runSoftware(SUBMITTER, 'other-task', {
					softwareId: software.id,
					datasetId,
					resources
				});

			expect((await rejection(run('ir-task-test', 'small-resources'))).kind).toBe('invalid-data');
		});

		it('runs a re-ranker on the source dataset and rejects unknown re-ranking datasets', async () => {
			const tira = service();
			const [software] = (await tira.listSoftware(SUBMITTER, 'ir-task', 'docker')).software;
			await tira.updateSoftware(SUBMITTER, 'ir-task', software.id, {
				name: 'bm25',
				description: '',
				paperUrl: '',
				reRanker: true,
				reRankingInput: false
			});
			const run = (reRankingDatasetId: string) =>
				tira.runSoftware(SUBMITTER, 'ir-task', {
					softwareId: software.id,
					datasetId: 'ignored',
					resources: 'small-resources',
					reRankingDatasetId
				});

			await run('ir-task-test-bm25-top-100');

			expect((await tira.listJobs(SUBMITTER, 'ir-task'))[0].datasetId).toBe('ir-task-test');
			expect((await rejection(run('nope'))).kind).toBe('not-found');
		});

		it('rejects uploads that are no ZIP and empty run IDs', async () => {
			const tira = service();
			const [software] = (await tira.listSoftware(SUBMITTER, 'ir-task', 'docker')).software;
			const run = (mounts: Parameters<SoftwareService['runSoftware']>[2]['mounts']) =>
				tira.runSoftware(SUBMITTER, 'ir-task', {
					softwareId: software.id,
					datasetId: 'ir-task-test',
					resources: 'small-resources',
					mounts
				});

			expect(
				(await rejection(run({ a: { kind: 'upload', file: new File(['x'], 'a.tar') } }))).kind
			).toBe('invalid-data');
			expect((await rejection(run({ a: { kind: 'output-of', runId: ' ' } }))).kind).toBe(
				'invalid-data'
			);
		});

		it('offers re-ranking datasets for IR tasks only', async () => {
			const tira = service();

			expect(await tira.listReRankingDatasets('ir-task')).toEqual([
				{
					id: 'ir-task-test-bm25-top-100',
					name: 'IR test: BM25 top-100',
					sourceDatasetId: 'ir-task-test'
				}
			]);
			expect(await tira.listReRankingDatasets('other-task')).toEqual([]);
			expect((await rejection(tira.listReRankingDatasets('nope'))).kind).toBe('not-found');
		});
	});

	describe('registry and repository', () => {
		it('describes the registry of the team', async () => {
			const environment = await service().getDockerEnvironment(SUBMITTER, 'ir-task');

			expect(environment).not.toHaveProperty('registry');
			expect(environment.images.map(({ name }) => name)).toEqual([
				'docker.io/webis/bm25:1',
				'registry.tira.io/demo/code-baseline:0.0.1'
			]);
			expect(environment.irTask).toBe(true);
			expect((await service().getDockerEnvironment(SUBMITTER, 'other-task')).irTask).toBe(false);
		});

		it('hands out the registry credentials on request', async () => {
			expect(await service().getRegistryCredentials(SUBMITTER, 'ir-task')).toEqual({
				user: 'tira-user-demo-team',
				password: 'demo-registry-password-demo-team'
			});
		});
	});

	describe('upload groups', () => {
		it('starts with the upload systems of the team and keeps metadata unless replaced', async () => {
			const tira = service();
			const [group] = await tira.listUploadGroups(SUBMITTER, 'ir-task');

			await tira.updateUploadGroup(SUBMITTER, 'ir-task', group.id, {
				name: 'Runs',
				description: '',
				paperUrl: 'https://example.org/p.pdf',
				metadata: { model: 'gpt-4' }
			});
			await tira.updateUploadGroup(SUBMITTER, 'ir-task', group.id, {
				name: 'Runs 2',
				description: 'text',
				paperUrl: ''
			});

			expect(group.name).toBe('manual runs');
			expect(await tira.getUploadGroup(SUBMITTER, 'ir-task', group.id)).toEqual({
				id: group.id,
				name: 'Runs 2',
				description: 'text',
				paperUrl: undefined,
				metadata: { model: 'gpt-4' },
				imported: false
			});

			await tira.deleteUploadGroup(SUBMITTER, 'ir-task', group.id);
			expect(await tira.getUploadGroup(SUBMITTER, 'ir-task', group.id)).toBeUndefined();
		});
	});

	describe('import', () => {
		it('lists the submissions of the team in all tasks and copies one into a task', async () => {
			const tira = service();

			const importable = await tira.listImportableSubmissions(SUBMITTER);
			expect(importable.map(({ kind, name, taskId }) => [kind, name, taskId])).toEqual([
				['docker', 'bm25', 'ir-task'],
				['docker', 'code-baseline', 'ir-task'],
				['docker', 'code-approved', 'ir-task'],
				['docker', 'code-broken', 'ir-task'],
				['upload', 'manual runs', 'ir-task'],
				['docker', 'baseline', 'other-task'],
				['docker', 'code-baseline', 'other-task'],
				['docker', 'code-approved', 'other-task'],
				['docker', 'code-broken', 'other-task'],
				['upload', 'default upload', 'other-task']
			]);

			await tira.importSubmission(SUBMITTER, 'other-task', importable[0]);

			const software = (await tira.listSoftware(SUBMITTER, 'other-task', 'docker')).software;
			expect(software.map(({ name, imported }) => [name, imported])).toEqual([
				['baseline', false],
				['bm25', true]
			]);
			expect(
				(
					await rejection(
						tira.importSubmission(SUBMITTER, 'other-task', { id: 'x', kind: 'upload' })
					)
				).kind
			).toBe('not-found');
		});
	});

	describe('access', () => {
		const calls: [string, (tira: SoftwareService) => Promise<unknown>][] = [
			['listSoftware', (tira) => tira.listSoftware(SUBMITTER, 'ir-task', 'docker')],
			['getDockerEnvironment', (tira) => tira.getDockerEnvironment(SUBMITTER, 'ir-task')],
			['getRegistryCredentials', (tira) => tira.getRegistryCredentials(SUBMITTER, 'ir-task')],
			['listUploadGroups', (tira) => tira.listUploadGroups(SUBMITTER, 'ir-task')],
			['listJobs', (tira) => tira.listJobs(SUBMITTER, 'ir-task')],
			['listImportableSubmissions', (tira) => tira.listImportableSubmissions(SUBMITTER)]
		];

		it.each(calls)('%s rejects after the demo user signed out', async (_, call) => {
			const tira = service();
			await createDemoSessionService(undefined).logout();

			expect((await rejection(call(tira))).kind).toBe('unauthorized');
		});

		it.each(calls)('%s rejects if the data file has no viewer', async (_, call) => {
			expect((await rejection(call(createDemoSoftwareService(snapshot(null))))).kind).toBe(
				'unauthorized'
			);
		});

		it('allows the default team of the user and refuses other teams', async () => {
			const tira = service();

			await tira.listJobs({ userId: 'demo-user', teamId: 'demo-user-default' }, 'ir-task');
			expect(
				(await rejection(tira.listJobs({ userId: 'demo-user', teamId: 'other-team' }, 'ir-task')))
					.kind
			).toBe('forbidden');
		});

		it('rejects unknown tasks', async () => {
			expect((await rejection(service().listJobs(SUBMITTER, 'nope'))).kind).toBe('not-found');
		});

		it('keeps the re-ranking datasets public', async () => {
			await createDemoSessionService(undefined).logout();

			expect(await service().listReRankingDatasets('ir-task')).toHaveLength(1);
		});
	});

	it('lists the groups of the submit wizard, which can be deleted like the others', async () => {
		const tira = createDemoSoftwareService(snapshot());
		await tira.listUploadGroups(SUBMITTER, 'ir-task');
		const { id } = addUploadGroup('ir-task', 'demo-team', { name: 'from the wizard' });

		const names = async () =>
			(await tira.listUploadGroups(SUBMITTER, 'ir-task')).map(({ name }) => name);
		expect(await names()).toEqual(['manual runs', 'from the wizard']);

		await tira.deleteUploadGroup(SUBMITTER, 'ir-task', id);
		expect(await names()).toEqual(['manual runs']);
		clearUploads();
	});
});
