/**
 * Logic of the compare view without UI or chart library: which systems get which color, and the
 * series and curves the charts draw.
 */
import type { CsvCell } from '#lib/components/charts/export.ts';
import type { Leaderboard, LeaderboardEntry, Measure } from '#lib/data/index.ts';
import {
	f1,
	precisionForF1,
	precisionRecallPairs,
	systemLabels,
	type PrecisionRecallPair
} from './leaderboard.ts';

/**
 * Styles of compared systems, by slot. Colors are the Okabe-Ito palette, which stays apart with
 * color vision deficiencies; hatching (bars) and marker shapes (points) tell systems apart in
 * grayscale print too. The three cycles have different lengths, so a combination repeats only
 * after 24 bars or 40 points: any number of systems can be compared.
 */
export const SYSTEM_COLORS = [
	'#0072b2',
	'#d55e00',
	'#009e73',
	'#cc79a7',
	'#e69f00',
	'#56b4e9',
	'#000000',
	'#f0e442'
] as const;
export const SYSTEM_HATCHES = ['solid', 'diagonal', 'cross'] as const;
export const SYSTEM_MARKERS = ['circle', 'square', 'triangle', 'diamond', 'triangle-down'] as const;

export const systemColor = (slot: number) => SYSTEM_COLORS[slot % SYSTEM_COLORS.length];
export const systemHatch = (slot: number) => SYSTEM_HATCHES[slot % SYSTEM_HATCHES.length];
export const systemMarker = (slot: number) => SYSTEM_MARKERS[slot % SYSTEM_MARKERS.length];

/** Systems that are not compared, recessive. */
export const OTHER_COLOR = '#9a9a9a';

/** A compared system as the charts draw it; `slot` picks its color, hatching and marker. */
export interface ComparedSystem {
	entry: LeaderboardEntry;
	label: string;
	slot: number;
}

/** Another system of the dataset, drawn for context. */
export interface OtherSystem {
	entry: LeaderboardEntry;
	label: string;
}

export type ChartKind = 'metrics' | 'precision-recall';

/** A chart as the compare view and embedded charts draw it, with all the data it needs. */
export type ShownChart =
	| { kind: 'metrics'; measures: Leaderboard['measures']; systems: ComparedSystem[] }
	| {
			kind: 'precision-recall';
			pair: PrecisionRecallPair;
			systems: ComparedSystem[];
			others: OtherSystem[];
	  };

/** The chart kind of a URL parameter; anything unknown is the bar chart. */
export function parseChartKind(value: string | null | undefined): ChartKind {
	return value === 'precision-recall' ? 'precision-recall' : 'metrics';
}

/** The entries of `ids` that are on the leaderboard and have a slot, in the order of `ids`. */
export function comparedSystems(
	leaderboard: Leaderboard,
	ids: readonly string[],
	slots: ReadonlyMap<string, number>
): ComparedSystem[] {
	const labels = systemLabels(leaderboard.entries);
	return ids.flatMap((id) => {
		const entry = leaderboard.entries.find((candidate) => candidate.id === id);
		const slot = slots.get(id);
		return entry && slot !== undefined ? [{ entry, label: labels.get(id) ?? id, slot }] : [];
	});
}

/**
 * The chart to draw for the compared systems `ids`. The scatter plot needs a precision/recall pair
 * (that of `family`, or the first); without one, it is the bar chart.
 */
export function shownChart(
	leaderboard: Leaderboard,
	ids: readonly string[],
	slots: ReadonlyMap<string, number>,
	kind: ChartKind,
	family?: string
): ShownChart {
	const systems = comparedSystems(leaderboard, ids, slots);
	const pairs = precisionRecallPairs(leaderboard.measures);
	const pair = pairs.find((p) => p.family === family) ?? pairs[0];
	if (kind !== 'precision-recall' || !pair) {
		return { kind: 'metrics', measures: leaderboard.measures, systems };
	}
	const labels = systemLabels(leaderboard.entries);
	return {
		kind,
		pair,
		systems,
		others: leaderboard.entries
			.filter((entry) => !ids.includes(entry.id))
			.map((entry) => ({ entry, label: labels.get(entry.id) ?? entry.team.name }))
	};
}

/**
 * Gives each system a color slot and keeps it while the system stays: removing one system does
 * not repaint the others. New systems take the first free slot.
 */
export function assignSlots(
	previous: ReadonlyMap<string, number>,
	ids: readonly string[]
): Map<string, number> {
	const slots = new Map<string, number>();
	for (const id of ids) {
		const slot = previous.get(id);
		if (slot !== undefined) slots.set(id, slot);
	}
	for (const id of ids) {
		if (slots.has(id)) continue;
		const used = new Set(slots.values());
		let free = 0;
		while (used.has(free)) free++;
		slots.set(id, free);
	}
	return slots;
}

/**
 * The systems to show first when none were chosen: the best two by the leaderboard's main measure
 * (its default sort), or the first two.
 */
export function defaultSystems(
	entries: readonly LeaderboardEntry[],
	measures: readonly Measure[],
	sortBy?: string,
	count = 2
): string[] {
	const measure = measures.find((m) => m.key === sortBy) ?? measures[0];
	if (!measure) return entries.slice(0, count).map((entry) => entry.id);
	const sign = measure.better === 'higher' ? -1 : 1;
	return entries
		.filter((entry) => entry.scores[measure.key] !== undefined)
		.toSorted((a, b) => sign * (a.scores[measure.key] - b.scores[measure.key]))
		.slice(0, count)
		.map((entry) => entry.id);
}

/**
 * An upper axis bound with some room above the largest value. Scores up to 1 end on a step of 0.1
 * and at most at 1; larger values (counts, runtimes) get a round bound above them, so no bar is
 * ever cut off.
 */
export function axisMax(values: readonly number[]): number {
	const largest = Math.max(0, ...values.filter(Number.isFinite));
	if (largest <= 1) return Math.min(1, Math.max(0.1, Math.ceil((largest * 1.15) / 0.1) * 0.1));
	const target = largest * 1.1;
	const power = 10 ** Math.floor(Math.log10(target / 5));
	const step = ([1, 2, 2.5, 5, 10].find((m) => m * power >= target / 5) ?? 10) * power;
	return Math.ceil(target / step) * step;
}

/** Points of the curve of equal F1 within the chart, for the precision-recall chart. */
export function isoF1Curve(
	f: number,
	maxRecall: number,
	maxPrecision: number,
	steps = 60
): { x: number; y: number }[] {
	const points: { x: number; y: number }[] = [];
	for (let index = 0; index <= steps; index++) {
		const recall = (maxRecall * index) / steps;
		const precision = precisionForF1(f, recall);
		if (precision !== undefined && precision <= maxPrecision)
			points.push({ x: recall, y: precision });
	}
	return points;
}

/** The F1 levels worth drawing: on a 0.1 grid, inside the chart. */
export function isoF1Levels(maxRecall: number, maxPrecision: number): number[] {
	const levels: number[] = [];
	for (let f = 0.1; f < 1; f = Math.round((f + 0.1) * 10) / 10) {
		if (isoF1Curve(f, maxRecall, maxPrecision).length > 1) levels.push(f);
	}
	return levels;
}

/** The data of the bar chart as table rows: one row per system, one column per measure. */
export function metricsRows(
	measures: readonly Measure[],
	systems: readonly ComparedSystem[]
): CsvCell[][] {
	return [
		['system', 'team', 'run', ...measures.map((m) => m.label)],
		...systems.map(({ entry, label }) => [
			label,
			entry.team.name,
			entry.runId,
			...measures.map((m) => entry.scores[m.key])
		])
	];
}

/** The data of the precision-recall chart: every system with a point, compared ones first. */
export function precisionRecallRows(
	pair: PrecisionRecallPair,
	systems: readonly ComparedSystem[],
	others: readonly OtherSystem[]
): CsvCell[][] {
	const row = ({ entry, label }: OtherSystem, compared: boolean): CsvCell[] => {
		const recall = entry.scores[pair.recall.key];
		const precision = entry.scores[pair.precision.key];
		const score =
			recall === undefined || precision === undefined ? undefined : f1(precision, recall);
		return [label, entry.team.name, entry.runId, compared, recall, precision, score];
	};
	return [
		['system', 'team', 'run', 'compared', pair.recall.label, pair.precision.label, 'F1'],
		...systems.map((system) => row(system, true)),
		...others.map((system) => row(system, false))
	];
}
