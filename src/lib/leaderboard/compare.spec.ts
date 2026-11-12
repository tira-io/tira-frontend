import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
import {
	assignSlots,
	axisMax,
	defaultSystems,
	isoF1Curve,
	isoF1Levels,
	MAX_SYSTEMS,
	splitLabel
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

	it('gives no color beyond the limit', () => {
		expect(assignSlots(new Map(), ['a', 'b', 'c', 'd']).size).toBe(MAX_SYSTEMS);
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
	it('splits a label for two lines', () => {
		expect(splitLabel('micro-recall')).toEqual(['micro', 'recall']);
		expect(splitLabel('nDCG@10')).toEqual(['nDCG@10']);
	});

	it('leaves room above the largest value', () => {
		expect(axisMax([0.302, 0.143])).toBeCloseTo(0.4);
		expect(axisMax([])).toBe(0.1);
		expect(axisMax([0.95])).toBe(1);
	});

	it('draws iso-F1 curves of the right F1', () => {
		const curve = isoF1Curve(0.2, 0.4, 0.4);
		expect(curve.length).toBeGreaterThan(10);
		for (const point of curve) expect(f1(point.y, point.x)).toBeCloseTo(0.2);
		expect(isoF1Levels(0.4, 0.4)).toEqual([0.1, 0.2, 0.3]);
	});
});
