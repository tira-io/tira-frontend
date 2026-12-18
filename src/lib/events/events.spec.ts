import { describe, expect, it } from 'vitest';
import type { TiraEvent } from '#lib/data/model.ts';
import {
	editionsOf,
	eventOfTask,
	formatLocation,
	groupBySeries,
	newestFirst,
	shortName,
	yearsOf
} from './events.ts';

const event = (name: string, year: number, extra: Partial<TiraEvent> = {}): TiraEvent => ({
	id: `${name}-${year}`,
	name: `${name} ${year}`,
	year,
	series: name,
	taskIds: [],
	overviewPaperCount: 1,
	paperCount: 1,
	...extra
});

const touche2025 = event('Touché', 2025);
const pan2023 = event('PAN', 2023, { venue: 'CLEF', taskIds: ['authorship'] });
const pan2025 = event('PAN', 2025, { venue: 'CLEF 2.0' });
const cikm = event('CIKM', 2025, { series: undefined });
const events = [cikm, touche2025, pan2023, pan2025];

describe('groupBySeries', () => {
	it('puts the series with the most editions first and leaves out events without one', () => {
		const series = groupBySeries(events);

		expect(series.map(({ name, editionCount }) => [name, editionCount])).toEqual([
			['PAN', 2],
			['Touché', 1]
		]);
		expect(series[0].byYear.get(2023)).toEqual([pan2023]);
		expect(series[0].byYear.get(2024)).toBeUndefined();
	});

	it('takes the venue of the latest edition', () => {
		expect(groupBySeries(events)[0].venue).toBe('CLEF 2.0');
	});
});

describe('yearsOf', () => {
	it('includes years without an event', () => {
		expect(yearsOf(events)).toEqual([2023, 2024, 2025]);
	});

	it('is empty without events', () => {
		expect(yearsOf([])).toEqual([]);
	});
});

describe('newestFirst', () => {
	it('orders by year, then by size of the series, with other events last', () => {
		expect(newestFirst(events)).toEqual([pan2025, touche2025, cikm, pan2023]);
	});
});

describe('editionsOf', () => {
	it('lists the events of the same series, the first one first', () => {
		expect(editionsOf(pan2023, [pan2025, ...events.slice(0, 3)])).toEqual([pan2023, pan2025]);
	});

	it('does not take events without a series for one', () => {
		const semEval = event('SemEval', 2023, { series: undefined });
		expect(editionsOf(cikm, [...events, semEval])).toEqual([cikm]);
	});
});

it('eventOfTask finds the event a task belongs to', () => {
	expect(eventOfTask(events, 'authorship')).toBe(pan2023);
	expect(eventOfTask(events, 'unknown')).toBeUndefined();
});

it('shortName names the series and the year, or the event without a series', () => {
	expect(shortName({ ...pan2025, name: 'PAN @ CLEF 2025' })).toBe('PAN 2025');
	expect(shortName({ ...cikm, name: 'SemEval-2023' })).toBe('SemEval-2023');
});

it('formatLocation names city and country', () => {
	expect(formatLocation({ city: 'Jena', country: 'Germany' })).toBe('Jena, Germany');
});
