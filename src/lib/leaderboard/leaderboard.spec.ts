import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
import {
	bestCounts,
	bestScores,
	defaultDatasetId,
	f1,
	formatScore,
	parseSystems,
	precisionForF1,
	precisionRecallPairs,
	systemLabels
} from './leaderboard.ts';

const measure = (key: string, better: Measure['better'] = 'higher'): Measure => ({
	key,
	label: key,
	better
});

const entry = (id: string, scores: Record<string, number>, extra: Partial<LeaderboardEntry> = {}) =>
	({
		id,
		runId: id,
		team: { id: id.split(':')[0], name: id.split(':')[0] },
		submission: 'software',
		review: 'unreviewed',
		published: true,
		blinded: false,
		ownedByViewer: false,
		scores,
		links: {},
		...extra
	}) satisfies LeaderboardEntry;

describe('defaultDatasetId', () => {
	it('takes the first test dataset in the order of the source', () => {
		expect(
			defaultDatasetId([
				{ id: 'training-a', name: 'training-a', visibility: 'public' },
				{ id: 'test-b', name: 'test-b', visibility: 'confidential' },
				{ id: 'test-a', name: 'test-a', visibility: 'confidential' }
			])
		).toBe('test-b');
	});

	it('takes the first dataset without visibility, and nothing without datasets', () => {
		expect(
			defaultDatasetId([
				{ id: 'b', name: 'b' },
				{ id: 'a', name: 'a' }
			])
		).toBe('b');
		expect(defaultDatasetId([])).toBeUndefined();
	});
});

describe('bestScores and bestCounts', () => {
	const measures = [measure('f1'), measure('runtime', 'lower')];
	const entries = [
		entry('a:1', { f1: 0.5, runtime: 10 }),
		entry('b:1', { f1: 0.7, runtime: 30 }),
		entry('c:1', { f1: 0.7 })
	];

	it('takes the maximum or minimum by direction and ignores missing scores', () => {
		expect(bestScores(measures, entries)).toEqual(
			new Map([
				['f1', 0.7],
				['runtime', 10]
			])
		);
	});

	it('counts ties for every entry', () => {
		expect(bestCounts(measures, entries)).toEqual(
			new Map([
				['a:1', 1],
				['b:1', 1],
				['c:1', 1]
			])
		);
	});
});

describe('precisionRecallPairs', () => {
	it('pairs measures by family', () => {
		const pairs = precisionRecallPairs(
			['micro-recall', 'micro-precision', 'micro-f', 'macro-precision', 'bcubed-recall'].map(
				(key) => measure(key)
			)
		);
		expect(
			pairs.map(({ family, precision, recall }) => [family, precision.key, recall.key])
		).toEqual([['micro', 'micro-precision', 'micro-recall']]);
	});

	it('finds plain precision and recall, and nothing in IR measures', () => {
		expect(precisionRecallPairs([measure('Precision'), measure('Recall')])).toHaveLength(1);
		expect(precisionRecallPairs([measure('nDCG@10'), measure('P@10')])).toEqual([]);
	});
});

describe('systemLabels', () => {
	it('adds the approach only where a team has several entries', () => {
		const labels = systemLabels([
			entry('a:1', {}),
			entry('b:1', {}, { approach: 'BM25' }),
			entry('b:2', {}, { team: { id: 'b', name: 'b' } })
		]);
		expect([...labels.values()]).toEqual(['a', 'b · BM25', 'b · b:2']);
	});
});

describe('helpers', () => {
	it('formats scores with three decimals', () => {
		expect(formatScore(0.3)).toBe('0.300');
		expect(formatScore(undefined)).toBe('–');
	});

	it('parses the systems parameter', () => {
		expect(parseSystems('a:1, b:2,,a:1')).toEqual(['a:1', 'b:2']);
		expect(parseSystems(null)).toEqual([]);
	});

	it('computes F1 and inverts it', () => {
		expect(f1(0.5, 0.5)).toBe(0.5);
		expect(f1(0, 0)).toBe(0);
		expect(precisionForF1(0.2, 0.3)).toBeCloseTo(0.15);
		expect(f1(precisionForF1(0.2, 0.3) ?? 0, 0.3)).toBeCloseTo(0.2);
		expect(precisionForF1(0.3, 0.1)).toBeUndefined();
	});
});
