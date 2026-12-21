/**
 * The leaderboard of `GET /api/evaluations/{task_id}/{dataset_id}` (E20, `LeaderboardContext`).
 *
 * The specification types the runs loosely (`additionalProperties`); this reads the shape of the
 * live API (www.tira.io, November 2026):
 *
 * ```json
 * "ev_keys": ["nDCG@10", "RR"],
 * "table_headers": [{ "title": "nDCG@10", "key": "nDCG@10" }, …],
 * "table_sort_by": [{ "key": "nDCG@10", "order": "desc" }],
 * "runs": [{
 *   "vm_id": "tira-ir-starter", "input_software_name": "DFIC (…)", "run_id": "2023-02-09-18-04-17",
 *   "published": 1, "blinded": 0, "is_upload": false, "review_state": "valid",
 *   "owned_by_user": false, "link_to_team": "https://www.tira.io/g/…",
 *   "link_run_download": "/task/…/download/….zip", "link_serp": "/serp/…", "link_code": null,
 *   "nDCG@10": 0.431, "RR": "", …
 * }]
 * ```
 *
 * Quirks: flags are `0`/`1`, a missing score is `""`, and links are paths on the backend.
 *
 * The runs of a team (`GET /api/evaluations-of-vm/{task_id}/{vm_id}`, E21) are the same rows, each
 * with its `dataset_id`, and for uploads `review_comment`, and `valid_formats`; `toTeamRuns` reads
 * them. `link_results_download` (the evaluation's output) is in both.
 */
import { DataSourceError } from '../../errors.ts';
import type {
	Leaderboard,
	LeaderboardEntry,
	Measure,
	ReviewState,
	TeamRun,
	TeamRuns
} from '../../model.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import type { LegacyEnvelope } from '../legacy/envelope.ts';

/** Measures where a smaller value is better. The API does not say, so it is guessed from the name. */
const LOWER_IS_BETTER =
	/error|loss|runtime|\btime\b|latency|perplexity|distance|\b(?:r?mse|mae)\b/i;

export function measureDirection(key: string): Measure['better'] {
	return LOWER_IS_BETTER.test(key) ? 'lower' : 'higher';
}

export function toLeaderboard(
	envelope: LegacyEnvelope,
	label: string,
	options: { datasetId: string; baseUrl: string }
): Leaderboard {
	const context = requireRuns(envelope, label);
	const measures = readMeasures(context, { onlyWithHeader: false });

	const [sortBy] = context.has('table_sort_by') ? asArray(context.raw('table_sort_by')) : [];
	const defaultSort =
		isRecord(sortBy) && typeof sortBy.key === 'string' && measures.some((m) => m.key === sortBy.key)
			? {
					measure: sortBy.key,
					direction: sortBy.order === 'asc' ? ('asc' as const) : ('desc' as const)
				}
			: undefined;

	const runs = context.array('runs', (run) => run);
	const entries = skipInvalid(
		runs,
		(run, path) => toEntry(run, path, measures, options.baseUrl),
		`${context.path}.runs`
	);
	return { datasetId: options.datasetId, measures, defaultSort, entries: unique(entries) };
}

/**
 * The runs of a team for one software or upload group (E21), newest first like the old frontend
 * sorts them (run IDs are timestamps).
 *
 * - Measures without a column in `table_headers` are left out: the backend lists every measure of
 *   the team's runs in `ev_keys`, but a column only for those it shows a score of.
 * - A run evaluated several times is a row per evaluation, in the order the evaluations were made.
 *   The model has one entry per run, so the last row, the newest evaluation, is kept.
 * - Rows without a `dataset_id` are skipped, like the backend does it itself.
 */
export function toTeamRuns(
	envelope: LegacyEnvelope,
	label: string,
	options: { baseUrl: string }
): TeamRuns {
	const context = requireRuns(envelope, label);
	const measures = readMeasures(context, { onlyWithHeader: true });
	const runs = context.array('runs', (run) => run);
	const entries = skipInvalid(
		runs,
		(run, path): TeamRun => {
			const json = JsonObject.from(run, path);
			const comment = json.raw('review_comment');
			return {
				...toEntry(run, path, measures, options.baseUrl),
				datasetId: json.nonEmptyString('dataset_id'),
				reviewComment: typeof comment === 'string' && comment.trim() ? comment : undefined,
				metadataNames: metadataNamesOf(json.raw('valid_formats'))
			};
		},
		`${context.path}.runs`
	);
	const newest = new Map<string, TeamRun>();
	for (const entry of entries) {
		newest.delete(entry.id);
		newest.set(entry.id, entry);
	}
	return {
		measures,
		entries: [...newest.values()].sort((a, b) =>
			a.runId < b.runId ? 1 : a.runId > b.runId ? -1 : 0
		)
	};
}

/**
 * `valid_formats` is what `report_valid_formats` found in the run's output, e.g.
 * `{ "ir_metadata": ["ir-metadata.yml"], "run.txt": true }`; the names are those of its
 * `ir_metadata` documents.
 */
function metadataNamesOf(validFormats: unknown): string[] {
	const names = isRecord(validFormats) ? validFormats.ir_metadata : undefined;
	if (!Array.isArray(names)) return [];
	return [
		...new Set(names.filter((name): name is string => typeof name === 'string' && !!name.trim()))
	];
}

function requireRuns(envelope: LegacyEnvelope, label: string): JsonObject {
	const context = envelope.context;
	if (!context?.has('runs')) {
		throw new DataSourceError(
			envelope.failed ? 'server' : 'invalid-response',
			`${label}: ${envelope.message ?? 'the response has no context.runs'}`
		);
	}
	return context;
}

function readMeasures(context: JsonObject, { onlyWithHeader }: { onlyWithHeader: boolean }) {
	const titles = new Map<string, string>();
	for (const header of context.has('table_headers') ? asArray(context.raw('table_headers')) : []) {
		if (isRecord(header) && typeof header.key === 'string' && typeof header.title === 'string') {
			titles.set(header.key, header.title);
		}
	}
	const keys = context.has('ev_keys')
		? context.array('ev_keys', (key, path) => {
				if (typeof key !== 'string' || !key) {
					throw new DataSourceError('invalid-response', `${path}: expected a measure name`);
				}
				return key;
			})
		: [];
	const shown =
		onlyWithHeader && context.has('table_headers') ? keys.filter((key) => titles.has(key)) : keys;
	return [...new Set(shown)].map((key): Measure => ({
		key,
		label: titles.get(key) || key,
		better: measureDirection(key)
	}));
}

function toEntry(
	value: unknown,
	path: string,
	measures: readonly Measure[],
	baseUrl: string
): LeaderboardEntry {
	const json = JsonObject.from(value, path);
	const team = json.nonEmptyString('vm_id');
	const runId = json.nonEmptyString('run_id');

	const scores: Record<string, number> = {};
	for (const { key } of measures) {
		const score = toScore(json.raw(key));
		if (score !== undefined) scores[key] = score;
	}

	const teamUrl = httpUrlOrUndefined(json.optionalString('link_to_team'));
	return {
		id: `${team}:${runId}`,
		runId,
		team: { id: team, name: team, ...(teamUrl ? { url: teamUrl } : {}) },
		approach: json.optionalNonEmptyString('input_software_name'),
		submission: json.raw('is_upload') === true ? 'upload' : 'software',
		review: toReview(json.optionalString('review_state')),
		published: isTrue(json.raw('published')),
		blinded: isTrue(json.raw('blinded')),
		ownedByViewer: json.raw('owned_by_user') === true,
		scores,
		links: definedOnly({
			download: backendLink(json.raw('link_run_download'), baseUrl),
			results: backendLink(json.raw('link_results_download'), baseUrl),
			serp: backendLink(json.raw('link_serp'), baseUrl),
			code: backendLink(json.raw('link_code'), baseUrl)
		})
	};
}

function toReview(state: string | undefined): ReviewState {
	if (state === 'valid' || state === 'invalid') return state;
	return 'unreviewed';
}

/** A number, or a numeric string; `""` and anything else mean "no score". */
function toScore(value: unknown): number | undefined {
	if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
	if (typeof value === 'string' && value.trim() !== '') {
		const number = Number(value);
		return Number.isFinite(number) ? number : undefined;
	}
	return undefined;
}

const isTrue = (value: unknown) => value === true || value === 1 || value === '1';

/**
 * Links are absolute URLs or paths on the backend (`/task/…`). Paths are resolved against the API
 * base URL; with the frontend's own origin as base they stay paths.
 */
export function backendLink(value: unknown, baseUrl: string): string | undefined {
	if (typeof value !== 'string' || !value.trim()) return undefined;
	const link = value.trim();
	if (link.startsWith('/') && !link.startsWith('//')) {
		return baseUrl ? httpUrlOrUndefined(`${baseUrl}${link}`) : link;
	}
	return httpUrlOrUndefined(link);
}

/** The same run listed twice would break keyed lists; keep the first. */
function unique(entries: LeaderboardEntry[]): LeaderboardEntry[] {
	const seen = new Set<string>();
	return entries.filter((entry) => !seen.has(entry.id) && seen.add(entry.id));
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function definedOnly<T extends Record<string, string | undefined>>(object: T) {
	return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)) as {
		[K in keyof T]?: string;
	};
}
