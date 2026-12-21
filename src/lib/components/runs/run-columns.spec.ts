import { describe, expect, it } from 'vitest';
import type { TeamRun } from '#lib/data/model.ts';
import { datasetNamer, MEASURE_PREFIX, teamRunColumns } from './run-columns.ts';

const run: TeamRun = {
	id: 'r1',
	runId: '2024-01-01-10-00-00',
	datasetId: 'test-2024',
	team: { id: 'team-a', name: 'team-a' },
	submission: 'software',
	review: 'valid',
	published: true,
	blinded: false,
	ownedByViewer: true,
	scores: { ndcg: 0.51234 },
	links: {},
	metadataNames: []
};

describe('teamRunColumns', () => {
	const columns = teamRunColumns(
		[
			{ key: 'ndcg', label: 'nDCG@10', better: 'higher' },
			{ key: 'p', label: 'P@10', better: 'higher' }
		],
		datasetNamer([{ id: 'test-2024', name: 'Test 2024' }])
	);
	const column = (id: string) => columns.find((c) => c.id === id)!;

	it('names the dataset and states the run', () => {
		expect(columns.map((c) => c.id)).toEqual([
			'dataset',
			'run',
			'state',
			`${MEASURE_PREFIX}ndcg`,
			`${MEASURE_PREFIX}p`
		]);
		expect(column('dataset').value(run)).toBe('Test 2024');
		expect(column('state').value(run)).toBe('Valid · Published');
	});

	it('formats scores and sorts missing ones last', () => {
		expect(column(`${MEASURE_PREFIX}ndcg`).text?.(run)).toBe('0.512');
		expect(column(`${MEASURE_PREFIX}p`).value(run)).toBe('');
		expect(column(`${MEASURE_PREFIX}p`).text?.(run)).toBe('–');
	});
});

describe('datasetNamer', () => {
	it('shows unknown datasets by their ID', () => {
		expect(datasetNamer([])('other')).toBe('other');
	});
});
