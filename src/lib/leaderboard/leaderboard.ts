/**
 * Leaderboard logic without UI: which dataset a task shows first, which scores are the best, how
 * measures pair up for a precision-recall chart, and how systems are named.
 */
import type { LeaderboardEntry, Measure, TaskDataset } from '#lib/data/index.ts';

/**
 * The dataset a task's leaderboard shows first: the first test dataset (where the ranking counts),
 * else the first dataset, in the order the source lists them. Sources that do not tell the
 * visibility (the legacy API) list the datasets by name, which puts test data of a year first.
 */
export function defaultDatasetId(datasets: readonly TaskDataset[]): string | undefined {
	return (datasets.find((dataset) => dataset.visibility === 'confidential') ?? datasets[0])?.id;
}

/** The best score per measure among `entries`, by the measure's direction. */
export function bestScores(
	measures: readonly Measure[],
	entries: readonly LeaderboardEntry[]
): Map<string, number> {
	const best = new Map<string, number>();
	for (const measure of measures) {
		for (const entry of entries) {
			const score = entry.scores[measure.key];
			if (score === undefined) continue;
			const current = best.get(measure.key);
			if (current === undefined || isBetter(measure, score, current)) best.set(measure.key, score);
		}
	}
	return best;
}

export function isBetter(measure: Measure, score: number, than: number): boolean {
	return measure.better === 'higher' ? score > than : score < than;
}

/** For each entry, on how many of the measures it has the best score (ties count for all). */
export function bestCounts(
	measures: readonly Measure[],
	entries: readonly LeaderboardEntry[]
): Map<string, number> {
	const best = bestScores(measures, entries);
	return new Map(
		entries.map((entry) => [
			entry.id,
			measures.filter((m) => best.has(m.key) && entry.scores[m.key] === best.get(m.key)).length
		])
	);
}

/** A precision and a recall measure of the same kind, e.g. `micro-precision` and `micro-recall`. */
export interface PrecisionRecallPair {
	/** `micro`, `macro`, … or `''` for plain `precision` / `recall`. */
	readonly family: string;
	readonly precision: Measure;
	readonly recall: Measure;
}

const PART = /^(.*?)[\s_-]*(precision|recall)$/i;

export function precisionRecallPairs(measures: readonly Measure[]): PrecisionRecallPair[] {
	const families = new Map<string, { precision?: Measure; recall?: Measure }>();
	for (const measure of measures) {
		const match = PART.exec(measure.key);
		if (!match) continue;
		const family = match[1];
		const part = match[2].toLowerCase() as 'precision' | 'recall';
		families.set(family, { ...families.get(family), [part]: measure });
	}
	return [...families]
		.filter(([, pair]) => pair.precision && pair.recall)
		.map(([family, pair]) => ({
			family,
			precision: pair.precision as Measure,
			recall: pair.recall as Measure
		}));
}

/** 0.3 → `0.300`: scores with three decimals, so a column of them lines up. */
export function formatScore(score: number | undefined): string {
	return score === undefined ? '–' : score.toFixed(3);
}

/**
 * A short, unique name per entry: the team, plus the approach or run where a team has several
 * entries.
 */
export function systemLabels(entries: readonly LeaderboardEntry[]): Map<string, string> {
	const perTeam = new Map<string, number>();
	for (const entry of entries) perTeam.set(entry.team.id, (perTeam.get(entry.team.id) ?? 0) + 1);
	return new Map(
		entries.map((entry) => [
			entry.id,
			(perTeam.get(entry.team.id) ?? 0) > 1
				? `${entry.team.name} · ${entry.approach ?? entry.runId}`
				: entry.team.name
		])
	);
}

/** `?systems=` of the compare view: entry IDs, comma separated. */
export function parseSystems(value: string | null): string[] {
	return [
		...new Set(
			(value ?? '')
				.split(',')
				.map((id) => id.trim())
				.filter(Boolean)
		)
	];
}

/** The F1 score of a precision and a recall; the curves of equal F1 in the precision-recall chart. */
export function f1(precision: number, recall: number): number {
	return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
}

/** The precision that gives `f` at `recall`, or `undefined` where no precision can reach it. */
export function precisionForF1(f: number, recall: number): number | undefined {
	const denominator = 2 * recall - f;
	if (denominator <= 0) return undefined;
	const precision = (f * recall) / denominator;
	return precision <= 1 ? precision : undefined;
}
