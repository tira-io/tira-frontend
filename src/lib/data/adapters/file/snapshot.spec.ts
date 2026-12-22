import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createFileDataSource } from './file-data-source.ts';
import { decodeSnapshot } from './snapshot.ts';

const TASK = {
	id: 'pan-2025',
	name: 'PAN 2025',
	organizer: { id: 'pan', name: 'PAN' },
	submissionCount: 3
};
const DATASET = {
	id: 'pan-2025-test',
	name: 'pan-2025',
	task: { id: 'pan-2025', name: 'PAN 2025' },
	visibility: 'confidential'
};

describe('decodeSnapshot', () => {
	it('reads tasks and datasets and fills defaults', () => {
		const snapshot = decodeSnapshot({ version: 1, tasks: [TASK], datasets: [DATASET] }, 'f.json');

		expect(snapshot.tasks).toEqual([
			{ ...TASK, description: '', type: 'standard', featured: false }
		]);
		expect(snapshot.datasets).toEqual([{ ...DATASET, irDatasetsIds: [], downloads: [] }]);
		expect(snapshot.statistics).toEqual({ taskCount: 1, datasetCount: 1 });
		expect(snapshot.registrationRequired).toEqual(new Set());
	});

	it('reads the tasks that require a registration, which must exist', () => {
		const base = { version: 1, tasks: [TASK], datasets: [DATASET] };

		expect(
			decodeSnapshot({ ...base, registrationRequired: [TASK.id] }, 'f.json').registrationRequired
		).toEqual(new Set([TASK.id]));
		expect(() => decodeSnapshot({ ...base, registrationRequired: ['nope'] }, 'f.json')).toThrow(
			/registrationRequired/
		);
	});

	it('reads how a task lets participants submit', () => {
		const [open, restricted] = decodeSnapshot(
			{
				version: 1,
				tasks: [TASK, { ...TASK, id: 'other', submissionOptions: { channels: ['runs'] } }],
				datasets: []
			},
			'f.json'
		).tasks;

		expect(open.submissionOptions).toBeUndefined();
		expect(restricted.submissionOptions).toMatchObject({
			channels: ['runs'],
			runUpload: 'grouped'
		});
	});

	it.each([
		[{ version: 2, tasks: [], datasets: [] }, 'f.json.version: must be 1, got 2'],
		[
			{ version: 1, tasks: [{ ...TASK, submissionOptions: { channels: ['fax'] } }], datasets: [] },
			'f.json.tasks[0].submissionOptions.channels[0]: expected one of'
		],
		[
			{ version: 1, tasks: [{ ...TASK, type: 'retrieval' }], datasets: [] },
			'f.json.tasks[0].type: must be one of standard, ir, got "retrieval"'
		],
		[
			{ version: 1, tasks: [{ ...TASK, website: 'javascript:alert(1)' }], datasets: [] },
			'f.json.tasks[0].website: must be an http(s) URL'
		],
		[{ version: 1, tasks: [TASK, TASK], datasets: [] }, 'the ID "pan-2025" is used twice'],
		[
			{ version: 1, tasks: [], datasets: [DATASET] },
			'f.json.datasets[0].task.id: no task with ID "pan-2025" in tasks'
		],
		[
			{ version: 1, tasks: [TASK], datasets: [{ ...DATASET, visibility: undefined }] },
			'f.json.datasets[0].visibility: expected a string, got nothing'
		]
	])('rejects invalid data with its path (%#)', (data, message) => {
		expect(() => decodeSnapshot(data, 'f.json')).toThrow(message);
	});
});

describe('file data source', () => {
	it('answers from the snapshot', async () => {
		const source = createFileDataSource(
			decodeSnapshot({ version: 1, tasks: [TASK], datasets: [DATASET] }, 'f.json')
		);
		expect(await source.getTask('pan-2025')).toMatchObject({ name: 'PAN 2025' });
		expect(await source.getTask('missing')).toBeUndefined();
		expect(await source.getDataset('pan-2025-test')).toMatchObject({ visibility: 'confidential' });
		expect(await source.listDatasets()).toHaveLength(1);
	});

	it('has no TIREx catalog', async () => {
		const source = createFileDataSource(
			decodeSnapshot({ version: 1, tasks: [TASK], datasets: [DATASET] }, 'f.json')
		);
		expect(await source.listIrComponents()).toEqual([]);
		expect(await source.getIrComponentSnippet('any')).toBeUndefined();
	});
});

describe('mock-data/', () => {
	const directory = new URL('../../../../../mock-data/', import.meta.url);

	it.each(readdirSync(directory).filter((name) => name.endsWith('.json')))(
		'%s is valid',
		(name) => {
			const json: unknown = JSON.parse(readFileSync(new URL(name, directory), 'utf8'));
			expect(() => decodeSnapshot(json, name)).not.toThrow();
		}
	);
});

describe('leaderboards in a data file', () => {
	const base = { version: 1, tasks: [TASK], datasets: [DATASET] };
	const entry = { runId: 'r1', team: { id: 'pan' }, scores: { f1: 0.5 } };

	it('reads a leaderboard with defaults', async () => {
		const snapshot = decodeSnapshot(
			{
				...base,
				leaderboards: [{ datasetId: 'pan-2025-test', measures: [{ key: 'f1' }], entries: [entry] }]
			},
			'f.json'
		);
		const source = createFileDataSource(snapshot);

		expect(await source.getLeaderboard('pan-2025', 'pan-2025-test')).toEqual({
			datasetId: 'pan-2025-test',
			measures: [{ key: 'f1', label: 'f1', better: 'higher' }],
			defaultSort: undefined,
			entries: [
				{
					id: 'pan:r1',
					runId: 'r1',
					team: { id: 'pan', name: 'pan' },
					approach: undefined,
					submission: 'software',
					review: 'unreviewed',
					published: true,
					blinded: false,
					ownedByViewer: false,
					scores: { f1: 0.5 },
					links: {}
				}
			]
		});
		// A dataset without leaderboard has an empty one.
		expect(await source.getLeaderboard('pan-2025', 'other')).toEqual({
			datasetId: 'other',
			measures: [],
			entries: []
		});
	});

	it('reads the links of an entry, including the download of its evaluation', () => {
		const links = {
			download: '/task/pan-2025/user/pan/dataset/pan-2025-test/download/r1.zip',
			results: 'https://forum.tira.io/task/pan-2025/user/pan/dataset/pan-2025-test/download/e1.zip',
			serp: '/serp/pan-2025/user/pan/dataset/pan-2025-test/10/r1',
			code: 'https://github.com/pan/baseline'
		};
		const snapshot = decodeSnapshot(
			{
				...base,
				leaderboards: [
					{
						datasetId: 'pan-2025-test',
						measures: [{ key: 'f1' }],
						entries: [{ ...entry, links }]
					}
				]
			},
			'f.json'
		);

		expect(snapshot.leaderboards.get('pan-2025-test')?.entries[0].links).toEqual(links);
	});

	it.each([
		[
			{
				datasetId: 'pan-2025-test',
				measures: [{ key: 'f1' }],
				entries: [{ ...entry, links: { results: 'javascript:alert(1)' } }]
			},
			'links.results'
		],
		[
			{ datasetId: 'missing', measures: [], entries: [] },
			'f.json.leaderboards[0].datasetId: no dataset with ID "missing"'
		],
		[
			{ datasetId: 'pan-2025-test', measures: [{ key: 'f1' }, { key: 'f1' }], entries: [] },
			'"f1" is listed twice'
		],
		[
			{ datasetId: 'pan-2025-test', measures: [{ key: 'f1' }], entries: [entry, entry] },
			'the ID "pan:r1" is used twice'
		],
		[
			{
				datasetId: 'pan-2025-test',
				measures: [{ key: 'f1' }],
				entries: [{ ...entry, scores: { f1: 'high' } }]
			},
			'scores.f1: must be a number'
		],
		[
			{
				datasetId: 'pan-2025-test',
				measures: [{ key: 'f1' }],
				defaultSort: { measure: 'f2' },
				entries: []
			},
			'no measure "f2" in measures'
		]
	])('rejects an invalid leaderboard (%#)', (leaderboard, message) => {
		expect(() => decodeSnapshot({ ...base, leaderboards: [leaderboard] }, 'f.json')).toThrow(
			message
		);
	});
});

describe('systems in a data file', () => {
	const base = { version: 1, tasks: [TASK], datasets: [] };
	const vm = { team: 'pan', name: 'software1', kind: 'vm', tasks: ['pan-2025'] };
	const docker = {
		team: 'pan',
		name: 'baseline',
		kind: 'docker',
		tasks: ['pan-2025'],
		image: 'docker.io/pan/baseline:1',
		paperUrl: 'https://example.org/paper'
	};

	it('lists the systems and has details for Docker systems only', async () => {
		const source = createFileDataSource(
			decodeSnapshot({ ...base, systems: [vm, docker] }, 'f.json')
		);
		expect(await source.listSystems()).toEqual([
			{ team: 'pan', name: 'software1', kind: 'vm', taskIds: ['pan-2025'] },
			{ team: 'pan', name: 'baseline', kind: 'docker', taskIds: ['pan-2025'] }
		]);
		expect(await source.getSystem('pan', 'baseline')).toEqual({
			team: 'pan',
			name: 'baseline',
			taskId: 'pan-2025',
			image: 'docker.io/pan/baseline:1',
			paperUrl: 'https://example.org/paper',
			reRanker: false
		});
		expect(await source.getSystem('pan', 'software1')).toBeUndefined();
		expect(await source.getSystem('pan', 'missing')).toBeUndefined();
	});

	it('has no systems without the key', async () => {
		expect(await createFileDataSource(decodeSnapshot(base, 'f.json')).listSystems()).toEqual([]);
	});

	it.each([
		[[{ ...vm, kind: 'kubernetes' }], 'f.json.systems[0].kind: must be one of docker, vm, upload'],
		[[{ ...vm, tasks: ['other'] }], 'f.json.systems[0].tasks[0]: no task with ID "other" in tasks'],
		[[{ ...vm, tasks: [] }], 'f.json.systems[0].tasks: must name at least one task'],
		[[vm, vm], 'f.json.systems[1]: team "pan" has two systems named "software1"']
	])('rejects invalid systems with their path (%#)', (systems, message) => {
		expect(() => decodeSnapshot({ ...base, systems }, 'f.json')).toThrow(message);
	});
});

describe('viewer in a data file', () => {
	const base = { version: 1, tasks: [TASK], datasets: [] };

	it('reads the demo user with defaults', () => {
		expect(decodeSnapshot({ ...base, viewer: { username: 'demo' } }, 'f.json').viewer).toEqual({
			kind: 'user',
			username: 'demo',
			admin: false,
			teams: [],
			organizerOf: []
		});
	});

	it('has no viewer without the key', () => {
		expect(decodeSnapshot(base, 'f.json').viewer).toBeUndefined();
	});

	it.each([
		[{ username: '' }, 'f.json.viewer.username'],
		[{ username: 'demo', teams: [''] }, 'f.json.viewer.teams[0]: must be a non-empty string'],
		[{ username: 'demo', avatarUrl: 'javascript:x' }, 'f.json.viewer.avatarUrl: must be an http']
	])('rejects an invalid viewer with its path (%#)', (viewer, message) => {
		expect(() => decodeSnapshot({ ...base, viewer }, 'f.json')).toThrow(message);
	});
});
