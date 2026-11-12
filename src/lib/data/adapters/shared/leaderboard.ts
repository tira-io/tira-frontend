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
 */
import { DataSourceError } from '../../errors.ts';
import type { Leaderboard, LeaderboardEntry, Measure, ReviewState } from '../../model.ts';
import { JsonObject } from '../../internal/json.ts';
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
	const context = envelope.context;
	if (!context?.has('runs')) {
		throw new DataSourceError(
			envelope.failed ? 'server' : 'invalid-response',
			`${label}: ${envelope.message ?? 'the response has no context.runs'}`
		);
	}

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
	const measures: Measure[] = [...new Set(keys)].map((key) => ({
		key,
		label: titles.get(key) || key,
		better: measureDirection(key)
	}));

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

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

function definedOnly<T extends Record<string, string | undefined>>(object: T) {
	return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)) as {
		[K in keyof T]?: string;
	};
}
