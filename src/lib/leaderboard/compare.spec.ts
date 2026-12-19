import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
import {
	assignSlots,
	axisMax,
	defaultSystems,
	isoF1Curve,
	isoF1Levels,
	logAxis,
	metricsRows,
	precisionRecallRows
} from './compare.ts';
import { f1 } from './leaderboard.ts';

const entry = (id: string, scores: Record<string, number>): LeaderboardEntry => ({
	id,
	runId: id,
	team: { id, name: id },
	submission: 'software',
	review: 'unreviewed',
	published: true,
	blinded: false,
	ownedByViewer: false,
	scores,
	links: {}
});

describe('assignSlots', () => {
	it('keeps the color of the remaining systems when one is removed', () => {
		const first = assignSlots(new Map(), ['a', 'b', 'c']);
		expect([...first]).toEqual([
			['a', 0],
			['b', 1],
			['c', 2]
		]);

		const second = assignSlots(first, ['b', 'c']);
		expect([...second]).toEqual([
			['b', 1],
			['c', 2]
		]);

		// A new system takes the free slot.
		expect(assignSlots(second, ['b', 'c', 'd']).get('d')).toBe(0);
	});

	it('has a slot for any number of systems', () => {
		const ids = Array.from({ length: 12 }, (_, index) => `s${index}`);
		expect([...assignSlots(new Map(), ids).values()]).toEqual(ids.map((_, index) => index));
	});
});

describe('defaultSystems', () => {
	const measures: Measure[] = [
		{ key: 'f1', label: 'f1', better: 'higher' },
		{ key: 'time', label: 'time', better: 'lower' }
	];
	const entries = [
		entry('a', { f1: 0.2, time: 5 }),
		entry('b', { f1: 0.9, time: 9 }),
		entry('c', { f1: 0.5, time: 1 }),
		entry('d', { time: 3 })
	];

	it('takes the best two by the main measure and its direction', () => {
		expect(defaultSystems(entries, measures, 'f1')).toEqual(['b', 'c']);
		expect(defaultSystems(entries, measures, 'time')).toEqual(['c', 'd']);
	});

	it('falls back to the first measure, and to the first entries', () => {
		expect(defaultSystems(entries, measures)).toEqual(['b', 'c']);
		expect(defaultSystems(entries, [])).toEqual(['a', 'b']);
	});
});

describe('chart helpers', () => {
	it('leaves room above the largest value', () => {
		expect(axisMax([0.302, 0.143])).toBeCloseTo(0.4);
		expect(axisMax([])).toBe(0.1);
		expect(axisMax([0.95])).toBe(1);
	});

	it('goes beyond 1 for values that are no scores, so no bar is cut off', () => {
		expect(axisMax([0.5, 3])).toBe(4);
		expect(axisMax([1.0001])).toBeGreaterThan(1.0001);
		expect(axisMax([1234])).toBe(1500);
	});

	it('spans whole powers of ten on a log axis and ignores values of 0 or less', () => {
		expect(logAxis([0.302, 0.143])).toEqual({ min: 0.1, max: 1, ticks: [0.1, 0.2, 0.5, 1] });
		expect(logAxis([0.004, 0, -1, 1234])).toEqual({
			min: 0.001,
			max: 10000,
			ticks: [0.001, 0.01, 0.1, 1, 10, 100, 1000, 10000]
		});
		expect(logAxis([10])).toEqual({ min: 1, max: 10, ticks: [1, 2, 5, 10] });
		expect(logAxis([0.1, 0.5])).toEqual({
			min: 0.01,
			max: 1,
			ticks: [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]
		});
		expect(logAxis([0])).toEqual({ min: 0.1, max: 1, ticks: [0.1, 1] });
	});

	it('draws iso-F1 curves of the right F1', () => {
		const curve = isoF1Curve(0.2, 0.4, 0.4);
		expect(curve.length).toBeGreaterThan(10);
		for (const point of curve) expect(f1(point.y, point.x)).toBeCloseTo(0.2);
		expect(isoF1Levels(0.4, 0.4)).toEqual([0.1, 0.2, 0.3]);
	});
});

describe('chart data as rows', () => {
	const measures: Measure[] = [
		{ key: 'precision', label: 'Precision', better: 'higher' },
		{ key: 'recall', label: 'Recall', better: 'higher' }
	];
	const a = entry('a', { precision: 0.5, recall: 1 });
	const b = entry('b', { precision: 0.25 });

	it('has one row per compared system and a column per measure', () => {
		expect(metricsRows(measures, [{ entry: b, label: 'B', slot: 0 }])).toEqual([
			['system', 'team', 'run', 'Precision', 'Recall'],
			['B', 'b', 'b', 0.25, undefined]
		]);
	});

	it('lists compared systems first, with their F1', () => {
		const pair = { family: '', precision: measures[0], recall: measures[1] };
		const rows = precisionRecallRows(
			pair,
			[{ entry: a, label: 'A', slot: 0 }],
			[{ entry: b, label: 'B' }]
		);
		expect(rows[1]).toEqual(['A', 'a', 'a', true, 1, 0.5, f1(0.5, 1)]);
		expect(rows[2]).toEqual(['B', 'b', 'b', false, undefined, 0.25, undefined]);
	});
});
