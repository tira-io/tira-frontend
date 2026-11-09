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
	});

	it.each([
		[{ version: 2, tasks: [], datasets: [] }, 'f.json.version: must be 1, got 2'],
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
