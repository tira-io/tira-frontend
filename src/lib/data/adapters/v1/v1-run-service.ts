/**
 * `RunService` for the planned TIRA 1.0 REST API.
 *
 * The target specification has the paths, but not what they need to do: `GET/PATCH/DELETE
 * /v1/runs/{runId}` (V13–V15), `GET/PATCH /v1/runs/{runId}/review` (V16, V17) and
 * `GET /v1/tasks/{taskId}/evaluations` (V22) have no request or response schemas, are admin-only or
 * not implemented. `docs/v1-proposal/runs.md` proposes them, and the endpoints the specification
 * lacks, as R1–R11 (marked `PROPOSAL` below). They fix the flaws of the legacy endpoints: a run is
 * identified by its ID alone and the backend checks the viewer against the run's own team (no
 * `vm_id` in the path to borrow), changes are `PATCH`/`POST`/`DELETE` with the CSRF token, errors
 * are problem+json with real status codes (403, not 405), and starting an evaluation answers 202.
 *
 * Until the backend implements them, this service only works against a mock of the proposal.
 */
import { DataSourceError } from '../../errors.ts';
import {
	assertOk,
	buildUrl,
	createHttpClient,
	expandPath,
	type ApiOptions,
	type JsonResponse,
	type QueryParams
} from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { readProblem } from '../../internal/problem.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import {
	REVIEW_STATES,
	type Measure,
	type ReproductionCommand,
	type ReviewState,
	type RunDetails,
	type RunInspection,
	type RunReview,
	type TeamRun,
	type TeamRuns
} from '../../model.ts';
import type { RunService } from '../../run-service.ts';
import { assertConsistent, comparisonDepth } from '../legacy/legacy-run-service.ts';
import { backendLink, measureDirection } from '../shared/leaderboard.ts';
import { v1CsrfToken } from './csrf.ts';
import { problemMessage } from './problem.ts';

/** The endpoints this adapter uses, written as in the specification or the proposal. */
const V1_RUN_ENDPOINTS = {
	/**
	 * V22 with the filters and the response of PROPOSAL R1 (replaces E21); without `filter[vmId]`
	 * and with `filter[reviewState]` for reviewers (PROPOSAL R12, replaces E20 with
	 * `show_only_unreviewed`).
	 */
	teamRuns: '/v1/tasks/{taskId}/evaluations',
	/** PROPOSAL R2 (`GET`, replaces E22) and R3 (`POST`, replaces E27). */
	evaluations: '/v1/runs/{runId}/evaluations',
	/** V16 with the response of PROPOSAL R4 (replaces E23); V17 as PROPOSAL R6 (replaces E26). */
	review: '/v1/runs/{runId}/review',
	/** PROPOSAL R5: what the viewer may see of the output (replaces E23). */
	output: '/v1/runs/{runId}/output',
	/** V14 as PROPOSAL R7 (`PATCH`, replaces E24, E25); V15 as PROPOSAL R8 (`DELETE`, replaces E28). */
	run: '/v1/runs/{runId}',
	/** PROPOSAL R9 (replaces E29). */
	reproduction: '/v1/runs/{runId}/reproduction',
	/** PROPOSAL R10 (replaces E30). */
	metadata: '/v1/runs/{runId}/metadata/{name}',
	/** PROPOSAL R11: an HTML page, only linked (replaces E33). */
	comparison: '/v1/tasks/{taskId}/comparisons/{runId}/{otherRunId}'
} as const;

/** The media type of `PATCH` bodies (RFC 7396): only the fields sent change. */
const MERGE_PATCH = 'application/merge-patch+json';

export function createV1RunService({ baseUrl, fetch }: ApiOptions): RunService {
	// Acts for the signed-in user: sends the session cookie, also to an API on another origin of the
	// same site, and the CSRF token that Django requires for session-authenticated writes.
	const csrfToken = v1CsrfToken(createHttpClient({ baseUrl, fetch, credentials: 'include' }));
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });
	const send = (
		method: 'PATCH' | 'DELETE',
		path: string,
		body?: Readonly<Record<string, unknown>>
	) =>
		method === 'PATCH' ? http.patch(path, { body, contentType: MERGE_PATCH }) : http.delete(path);

	const checked = (response: JsonResponse) => assertOk(response, problemMessage);

	/** 409 means the backend refuses the change because of the run's state; the detail says why. */
	function allowed(response: JsonResponse): JsonResponse {
		if (response.status === 409) {
			throw new DataSourceError(
				'forbidden',
				`${response.label}: ${problemMessage(response.body) ?? 'the run cannot be changed in its current state'}`,
				{ status: 409, problem: readProblem(response.body, response.requestId) }
			);
		}
		return checked(response);
	}

	const runPath = (template: string, runId: string) => expandPath(template, { runId });

	/** `undefined` for the given statuses, the body of a success, a `DataSourceError` otherwise. */
	async function getOptional(
		path: string,
		absent: readonly number[]
	): Promise<{ json: JsonObject; label: string } | undefined> {
		const response = await http.get(path);
		if (absent.includes(response.status)) return undefined;
		checked(response);
		return { json: JsonObject.from(response.body, response.label), label: response.label };
	}

	return {
		async listUnreviewedRuns(taskId, datasetId) {
			const query: QueryParams = {
				'filter[datasetId]': datasetId,
				'filter[reviewState]': 'unreviewed'
			};
			const response = checked(
				await http.get(expandPath(V1_RUN_ENDPOINTS.teamRuns, { taskId }), query)
			);
			if (response.status === 204) return [];
			return toTeamRuns(JsonObject.from(response.body, response.label), baseUrl).entries;
		},

		async listTeamRuns(taskId, team, selection) {
			const query: QueryParams = {
				'filter[vmId]': team,
				...(selection.kind === 'software'
					? { 'filter[softwareId]': selection.softwareId }
					: selection.kind === 'upload-group'
						? { 'filter[uploadGroupId]': selection.groupId }
						: { 'filter[submissionType]': 'upload' })
			};
			const response = checked(
				await http.get(expandPath(V1_RUN_ENDPOINTS.teamRuns, { taskId }), query)
			);
			// 204: nothing to list.
			if (response.status === 204) return { measures: [], entries: [] };
			return toTeamRuns(JsonObject.from(response.body, response.label), baseUrl);
		},

		async listEvaluations({ runId }) {
			const response = checked(await http.get(runPath(V1_RUN_ENDPOINTS.evaluations, runId)));
			if (response.status === 204) return [];
			const json = JsonObject.from(response.body, response.label);
			if (!json.has('evaluations')) return [];
			return json.array('evaluations', (item, path) =>
				JsonObject.from(item, path).nonEmptyString('runId')
			);
		},

		async inspectRun({ runId }) {
			const [review, output] = await Promise.all([
				http.get(runPath(V1_RUN_ENDPOINTS.review, runId)),
				http.get(runPath(V1_RUN_ENDPOINTS.output, runId))
			]);
			return toInspection(
				JsonObject.from(checked(review).body, review.label),
				JsonObject.from(checked(output).body, output.label)
			);
		},

		async saveReview({ runId }, review) {
			assertConsistent(review);
			checked(
				await send('PATCH', runPath(V1_RUN_ENDPOINTS.review, runId), {
					noErrors: review.noErrors,
					invalidOutput: review.outputError,
					hasErrorOutput: review.outputError,
					otherErrors: review.softwareError,
					comment: review.comment
				})
			);
		},

		async setPublished({ runId }, published) {
			allowed(await send('PATCH', runPath(V1_RUN_ENDPOINTS.run, runId), { published }));
		},

		async setBlinded({ runId }, blinded) {
			allowed(await send('PATCH', runPath(V1_RUN_ENDPOINTS.run, runId), { blinded }));
		},

		async evaluateRun({ runId }) {
			// 202: the evaluation is enqueued; its run appears in `listEvaluations` once it exists.
			allowed(await http.post(runPath(V1_RUN_ENDPOINTS.evaluations, runId)));
		},

		async deleteRun({ runId }) {
			allowed(await send('DELETE', runPath(V1_RUN_ENDPOINTS.run, runId)));
		},

		async getRunDetails(_taskId, { runId }) {
			// 401, 403 and 404 all mean the viewer may not see the run (V1UnauthorizedOrNotFoundError).
			const result = await getOptional(
				runPath(V1_RUN_ENDPOINTS.reproduction, runId),
				[401, 403, 404]
			);
			return result && toDetails(result.json, result.label);
		},

		async getRunMetadata(_taskId, { runId }, name) {
			const result = await getOptional(
				expandPath(V1_RUN_ENDPOINTS.metadata, { runId, name }),
				[404]
			);
			if (!result) return undefined;
			const fields = result.json.raw('fields');
			if (!isRecord(fields)) {
				throw new DataSourceError(
					'invalid-response',
					`${result.label}: fields: expected an object`
				);
			}
			return { fields, raw: result.json.optionalString('raw') ?? '' };
		},

		getComparisonUrl(taskId, [runId, otherRunId], depth = 10) {
			return buildUrl(
				baseUrl,
				expandPath(V1_RUN_ENDPOINTS.comparison, { taskId, runId, otherRunId }),
				{ depth: comparisonDepth(depth) }
			);
		}
	};
}

function toTeamRuns(json: JsonObject, baseUrl: string): TeamRuns {
	const measures = json.has('measures')
		? json.array('measures', (item, path): Measure => {
				const measure = JsonObject.from(item, path);
				const key = measure.nonEmptyString('key');
				const better = measure.optionalString('better');
				return {
					key,
					label: measure.optionalNonEmptyString('label') ?? key,
					better: better === 'lower' || better === 'higher' ? better : measureDirection(key)
				};
			})
		: [];
	const runs = json.has('runs') ? json.array('runs', (item) => item) : [];
	return {
		measures,
		entries: skipInvalid(
			runs,
			(item, path) => toTeamRun(JsonObject.from(item, path), measures, baseUrl),
			`${json.path}.runs`
		)
	};
}

function toTeamRun(run: JsonObject, measures: readonly Measure[], baseUrl: string): TeamRun {
	const runId = run.nonEmptyString('runId');
	const team = run.object('team');
	const teamId = team.nonEmptyString('id');
	const teamUrl = backendLink(team.raw('url'), baseUrl);
	const scores: Record<string, number> = {};
	const rawScores = run.optionalObject('scores');
	for (const { key } of measures) {
		const score = rawScores?.raw(key);
		if (typeof score === 'number' && Number.isFinite(score)) scores[key] = score;
	}
	const links = run.optionalObject('links');
	const link = (key: string) => backendLink(links?.raw(key), baseUrl);
	const download = link('download');
	const results = link('results');
	const serp = link('serp');
	const code = link('code');
	return {
		id: `${teamId}:${runId}`,
		runId,
		datasetId: run.nonEmptyString('datasetId'),
		reviewComment: run.optionalNonEmptyString('reviewComment'),
		metadataNames: [...new Set(run.nonEmptyStrings('metadataNames'))],
		team: {
			id: teamId,
			name: team.optionalNonEmptyString('name') ?? teamId,
			...(teamUrl ? { url: teamUrl } : {})
		},
		approach: run.optionalNonEmptyString('approach'),
		submission: run.optionalString('submission') === 'upload' ? 'upload' : 'software',
		review: toReviewState(run.optionalString('review')),
		published: run.optionalBoolean('published') ?? false,
		blinded: run.optionalBoolean('blinded') ?? false,
		ownedByViewer: run.optionalBoolean('ownedByViewer') ?? false,
		scores,
		links: {
			...(download ? { download } : {}),
			...(results ? { results } : {}),
			...(serp ? { serp } : {}),
			...(code ? { code } : {})
		}
	};
}

function toReviewState(value: string | undefined): ReviewState {
	return REVIEW_STATES.find((state) => state === value) ?? 'unreviewed';
}

function toInspection(review: JsonObject, output: JsonObject): RunInspection {
	const runtime: Record<string, string> = {};
	const rawRuntime = output.raw('runtime');
	for (const [key, value] of Object.entries(isRecord(rawRuntime) ? rawRuntime : {})) {
		if (typeof value === 'string' || typeof value === 'number') runtime[key] = String(value);
	}
	return {
		review: toReview(review),
		files: output.nonEmptyStrings('files'),
		stdout: output.optionalString('stdout'),
		stderr: output.optionalString('stderr'),
		tiraLog: output.optionalString('tiraLog'),
		runtime
	};
}

function toReview(review: JsonObject): RunReview {
	const flag = (key: string) => review.optionalBoolean(key) ?? false;
	return {
		state: toReviewState(review.optionalString('state')),
		noErrors: flag('noErrors'),
		missingOutput: flag('missingOutput'),
		extraneousOutput: flag('extraneousOutput'),
		invalidOutput: flag('invalidOutput'),
		hasErrorOutput: flag('hasErrorOutput'),
		otherErrors: flag('otherErrors'),
		comment: review.optionalString('comment') ?? '',
		published: flag('published'),
		blinded: flag('blinded'),
		reviewer: review.optionalNonEmptyString('reviewer'),
		reviewedAt: review.optionalNonEmptyString('reviewedAt')
	};
}

function toDetails(json: JsonObject, label: string): RunDetails {
	const commands = json.has('commands')
		? skipInvalid(
				json.array('commands', (item) => item),
				(item, path): ReproductionCommand => {
					const command = JsonObject.from(item, path);
					return { id: command.nonEmptyString('id'), command: command.nonEmptyString('command') };
				},
				`${label}: commands`
			)
		: [];
	return {
		description: json.optionalNonEmptyString('description'),
		commands,
		bibtex: json.optionalNonEmptyString('bibtex')
	};
}
