/**
 * Logic of the compare view without UI or chart library: which systems get which color, and the
 * series and curves the charts draw.
 */
import type { LeaderboardEntry, Measure } from '#lib/data/index.ts';
import { precisionForF1 } from './leaderboard.ts';

/**
 * Colors for compared systems, in fixed order (validated for color vision deficiencies on white:
 * every pair separates in a scatter plot). Only three pass that check, hence the limit.
 */
export const SYSTEM_COLORS = ['#2a78d6', '#eb6834', '#1baf7a'] as const;
export const MAX_SYSTEMS = SYSTEM_COLORS.length;
/** Systems that are not compared, recessive. */
export const OTHER_COLOR = '#b4b6bd';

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
		if (slot !== undefined && slot < MAX_SYSTEMS) slots.set(id, slot);
	}
	for (const id of ids) {
		if (slots.has(id)) continue;
		const used = new Set(slots.values());
		const free = SYSTEM_COLORS.findIndex((_, slot) => !used.has(slot));
		if (free === -1) break;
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

/** `micro-recall` → `['micro', 'recall']`: two lines under a bar group. */
export function splitLabel(label: string): string[] {
	const index = label.search(/[-_ ]/);
	return index > 0 ? [label.slice(0, index), label.slice(index + 1)] : [label];
}

/** An upper axis bound with some room above the largest value, on a step of `step`. */
export function axisMax(values: readonly number[], step = 0.1, ceiling = 1): number {
	const largest = Math.max(0, ...values);
	return Math.min(ceiling, Math.max(step, Math.ceil((largest * 1.15) / step) * step));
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
