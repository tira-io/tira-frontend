/**
 * `RunService` for the current TIRA API.
 *
 * Quirks handled here, besides those of `write-client.ts` (405 = forbidden, the login page as HTML =
 * not signed in, `status: 1` in an HTTP 200 envelope = failure):
 * - Publishing (E24), blinding (E25), starting an evaluation (E27) and deleting (E28) are `GET`
 *   requests that change state. They are only sent when a method is called, never prefetched, and
 *   the HTTP client never repeats them.
 * - Publish and blind answer without `context`: `{ status: "0", published, message }`. Blinding
 *   blinds for every value but `"false"`, so the adapter always sends `"true"` or `"false"`.
 * - A run and each of its evaluations have a review of their own, and the leaderboard goes by the one
 *   of the evaluation: it shows published evaluations, and hides one if it or its run is blinded. The
 *   old frontend had a tab per evaluation to set them one by one. Here a run is published and blinded
 *   as a whole, so E24 and E25 are sent for the run and all its evaluations (E22).
 * - Only TIRA admins can do so: E24 refuses organizers, whose own task it is, and E25 everyone else.
 * - E27 answers HTTP 412 with `status: "1"` and the misleading message "An evaluation is already in
 *   progress" when more than five evaluations exist; that becomes a clear `forbidden` error.
 * - E28 answers HTTP 202 also when it refuses, with `status: 1` and the misleading message "used as
 *   an input run". The backend refuses published runs and runs reviewed without errors.
 * - E23 sends the review with camelCase keys (`noErrors`), not the snake_case keys of the
 *   specification; both are read. The review has no state: it is derived like the backend derives
 *   `review_state` for the runs list (a reviewer other than `tira`, and no errors flagged). The
 *   output a viewer may not see is the string `"hidden"` (organizers always get it: the backend
 *   gives them the role guest there), which becomes `undefined`; the TIRA log is the stub `"foo"`,
 *   which is dropped too. The file list is the lines of a tree listing, as the backend stores it.
 * - E26 checks whether "no errors" contradicts the error flags but never returns the result, so a
 *   contradictory review would be saved. The adapter refuses it before sending.
 * - E29 names the reproduction commands `cli_command`, `python_command`, `docker_command` and
 *   `tira_run_export` for Docker software with a public image, and `tira-run-cli`, … (always
 *   `null`) otherwise; both are read. "No description is available." is the default, not a
 *   description. 405 (the run is not of this team or not visible) and the login page mean the viewer
 *   may not see the details.
 * - E30 answers errors with HTTP 500 and a JSON string served as `text/html`. An unknown document
 *   means the run has none.
 * - The runs to review are E20, the leaderboard, with `show_only_unreviewed=true`, as the old
 *   frontend's review overview loads them. The backend includes unpublished runs for admins and
 *   organizers only.
 * - E21 does not filter by task: `all-uploads` lists the uploads of the team in every task, like the
 *   old frontend shows them.
 * - Unknown runs, teams or datasets are `status: 1` with "… does not exist", which becomes
 *   `not-found`.
 * - The DiffIR comparison (E33) is admin-only in the backend. The old frontend links it relative to
 *   its own origin; here it is resolved against the API.
 */
import { DataSourceError } from '../../errors.ts';
import { buildUrl, expandPath, type ApiOptions, type JsonResponse } from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import type {
	ReproductionCommand,
	ReviewInput,
	ReviewState,
	RunDetails,
	RunInspection,
	RunRef,
	RunReview
} from '../../model.ts';
import type { RunService } from '../../run-service.ts';
import { toLeaderboard, toTeamRuns } from '../shared/leaderboard.ts';
import { decodeEnvelope, legacyErrorMessage, type LegacyEnvelope } from './envelope.ts';
import { createLegacyWriteClient } from './write-client.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_RUN_ENDPOINTS = {
	/** E20, with the query `show_only_unreviewed=true` */
	leaderboard: '/api/evaluations/{task_id}/{dataset_id}',
	/** E21, with the query `docker_software_id` or `upload_id` */
	teamRuns: '/api/evaluations-of-vm/{task_id}/{vm_id}',
	/** E22 */ evaluations: '/api/evaluations_of_run/{vm_id}/{run_id}',
	/** E23 */ review: '/api/review/{dataset_id}/{vm_id}/{run_id}',
	/** E24 */ publish: '/publish/{vm_id}/{dataset_id}/{run_id}/{value}',
	/** E25 */ blind: '/blind/{vm_id}/{dataset_id}/{run_id}/{value}',
	/** E26 */ editReview: '/tira-admin/edit-review/{dataset_id}/{vm_id}/{run_id}',
	/** E27 */ evaluate: '/grpc/{vm_id}/run_eval/{dataset_id}/{run_id}',
	/** E28 */ delete: '/grpc/{vm_id}/run_delete/{dataset_id}/{run_id}',
	/** E29 */ details: '/task/{task_id}/vm/{vm_id}/run_details/{run_id}',
	/** E30 */
	metadata: '/task/{task_id}/user/{vm_id}/dataset/{dataset_id}/view/{run_id}/metadata/{metadata}',
	/** E33: an HTML page, only linked. */ comparison:
		'/diffir/{task_id}/{topk}/{run_id_1}/{run_id_2}'
} as const;

/** `E21` lists all upload groups of a team with this `upload_id`. */
const ALL_UPLOADS = 'all-uploads';
/** What the old frontend links for a comparison. */
const DEFAULT_COMPARISON_DEPTH = 10;
/** Values of E23 for output the viewer may not see, and the stub of the TIRA log. */
const HIDDEN = 'hidden';
const TIRA_LOG_STUB = 'foo';
/** The line `get_run_file_list` puts in place of the listing if a run has none. */
const NO_FILES = 'There are no files in the Output';
const NO_DESCRIPTION = 'No description is available.';
/** The reviewer of automatic reviews; such a run counts as not reviewed. */
const AUTOMATIC_REVIEWER = 'tira';

export function createLegacyRunService(options: ApiOptions): RunService {
	const { http, protectedHttp, checked } = createLegacyWriteClient(options);
	const { baseUrl } = options;

	/** The envelope of a successful response; `status: 1` rejects, as `not-found` if it says so. */
	function succeeded(response: JsonResponse): { envelope: LegacyEnvelope; label: string } {
		const envelope = decodeEnvelope(checked(response).body, response.label);
		if (envelope.failed) throw reportedFailure(response, envelope.message);
		return { envelope, label: response.label };
	}

	/** E24, E25: sets a flag of the review and checks that the backend says it is set. */
	async function setFlag(
		template: string,
		flag: 'published' | 'blinded',
		run: { team: string; datasetId: string; runId: string },
		value: boolean
	): Promise<void> {
		const path = expandPath(template, {
			vm_id: run.team,
			dataset_id: run.datasetId,
			run_id: run.runId,
			value: String(value)
		});
		const response = await http.get(path);
		succeeded(response);
		const reported = JsonObject.from(response.body, response.label).raw(flag);
		if (typeof reported === 'boolean' && reported !== value) {
			throw new DataSourceError('server', `${response.label}: ${flag} is still ${reported}`, {
				status: response.status
			});
		}
	}

	/** Sets a flag for a run and all its evaluations. Repeating it after a failure is harmless. */
	async function setFlagWithEvaluations(
		template: string,
		flag: 'published' | 'blinded',
		run: RunRef,
		value: boolean
	): Promise<void> {
		const evaluations = await service.listEvaluations(run);
		await setFlag(template, flag, run, value);
		for (const runId of evaluations) {
			try {
				await setFlag(template, flag, { ...run, runId }, value);
			} catch (cause) {
				throw new DataSourceError(
					cause instanceof DataSourceError ? cause.kind : 'server',
					`The run ${run.runId} was changed, but its evaluation ${runId} was not, so the leaderboard may still show the old state. Try again. (${cause instanceof Error ? cause.message : String(cause)})`,
					{ cause }
				);
			}
		}
	}

	const service: RunService = {
		async listTeamRuns(taskId, team, selection) {
			const path = expandPath(LEGACY_RUN_ENDPOINTS.teamRuns, { task_id: taskId, vm_id: team });
			const query =
				selection.kind === 'software'
					? { docker_software_id: selection.softwareId }
					: { upload_id: selection.kind === 'upload-group' ? selection.groupId : ALL_UPLOADS };
			const response = await http.get(path, query);
			const envelope = decodeEnvelope(checked(response).body, response.label);
			return toTeamRuns(envelope, response.label, { baseUrl });
		},

		async listUnreviewedRuns(taskId, datasetId) {
			const path = expandPath(LEGACY_RUN_ENDPOINTS.leaderboard, {
				task_id: taskId,
				dataset_id: datasetId
			});
			const { envelope, label } = succeeded(await http.get(path, { show_only_unreviewed: 'true' }));
			return toLeaderboard(envelope, label, { datasetId, baseUrl }).entries;
		},

		async listEvaluations({ team, runId }) {
			const { envelope } = succeeded(
				await http.get(expandPath(LEGACY_RUN_ENDPOINTS.evaluations, { vm_id: team, run_id: runId }))
			);
			if (!envelope.context?.has('evaluations')) return [];
			// The old frontend skips `null` entries; the backend may send them for broken runs.
			const ids = envelope.context
				.array('evaluations', (id) => id)
				.filter((id): id is string => typeof id === 'string' && id.trim() !== '');
			return newestLast(ids);
		},

		async inspectRun({ team, datasetId, runId }) {
			const { envelope, label } = succeeded(
				await http.get(
					expandPath(LEGACY_RUN_ENDPOINTS.review, {
						dataset_id: datasetId,
						vm_id: team,
						run_id: runId
					})
				)
			);
			if (!envelope.context?.has('review')) {
				throw new DataSourceError('invalid-response', `${label}: the response has no review`);
			}
			return toInspection(envelope.context);
		},

		async saveReview({ team, datasetId, runId }, review) {
			assertConsistent(review);
			const path = expandPath(LEGACY_RUN_ENDPOINTS.editReview, {
				dataset_id: datasetId,
				vm_id: team,
				run_id: runId
			});
			succeeded(
				await protectedHttp.post(path, {
					body: {
						no_errors: review.noErrors,
						output_error: review.outputError,
						software_error: review.softwareError,
						comment: review.comment
					}
				})
			);
		},

		setPublished: (run, published) =>
			setFlagWithEvaluations(LEGACY_RUN_ENDPOINTS.publish, 'published', run, published),

		setBlinded: (run, blinded) =>
			setFlagWithEvaluations(LEGACY_RUN_ENDPOINTS.blind, 'blinded', run, blinded),

		async evaluateRun({ team, datasetId, runId }) {
			const response = await http.get(
				expandPath(LEGACY_RUN_ENDPOINTS.evaluate, {
					vm_id: team,
					dataset_id: datasetId,
					run_id: runId
				})
			);
			if (response.status === 412) {
				throw new DataSourceError(
					'forbidden',
					`${response.label}: TIRA does not start another evaluation of run ${runId}, it has more than five already (HTTP 412)`,
					{ status: 412 }
				);
			}
			succeeded(response);
		},

		async deleteRun({ team, datasetId, runId }) {
			const response = await http.get(
				expandPath(LEGACY_RUN_ENDPOINTS.delete, {
					vm_id: team,
					dataset_id: datasetId,
					run_id: runId
				})
			);
			const envelope = decodeEnvelope(checked(response).body, response.label);
			if (envelope.failed) {
				// The message blames dependent runs; the backend refuses because of the review.
				throw new DataSourceError(
					'forbidden',
					`${response.label}: TIRA refused to delete run ${runId}. Published runs and runs reviewed as valid cannot be deleted; ask the organizers.`,
					{ status: response.status }
				);
			}
		},

		async getRunDetails(taskId, { team, runId }) {
			const response = await http.get(
				expandPath(LEGACY_RUN_ENDPOINTS.details, { task_id: taskId, vm_id: team, run_id: runId })
			);
			let context: JsonObject | undefined;
			try {
				context = succeeded(response).envelope.context;
			} catch (error) {
				if (
					error instanceof DataSourceError &&
					(error.kind === 'forbidden' || error.kind === 'unauthorized')
				) {
					return undefined;
				}
				throw error;
			}
			if (!context) {
				throw new DataSourceError(
					'invalid-response',
					`${response.label}: the response has no context`
				);
			}
			return toDetails(context);
		},

		async getRunMetadata(taskId, { team, datasetId, runId }, name) {
			const path = expandPath(LEGACY_RUN_ENDPOINTS.metadata, {
				task_id: taskId,
				vm_id: team,
				dataset_id: datasetId,
				run_id: runId,
				metadata: name
			});
			const response = await http.get(path);
			if (response.status === 500) {
				const message = legacyErrorMessage(response.body);
				if (message && /^Metadata with name .* does not exist/.test(message)) return undefined;
			}
			const json = JsonObject.from(checked(response).body, response.label);
			if (decodeEnvelope(response.body, response.label).failed) {
				throw reportedFailure(response, legacyErrorMessage(response.body));
			}
			const fields = json.raw('metadata');
			const raw = json.raw('raw_metadata');
			if (!isRecord(fields)) {
				throw new DataSourceError(
					'invalid-response',
					`${response.label}: metadata: expected an object`
				);
			}
			return { fields, raw: typeof raw === 'string' ? raw : '' };
		},

		getComparisonUrl(taskId, [first, second], depth = DEFAULT_COMPARISON_DEPTH) {
			return buildUrl(
				baseUrl,
				expandPath(LEGACY_RUN_ENDPOINTS.comparison, {
					task_id: taskId,
					topk: String(comparisonDepth(depth)),
					run_id_1: first,
					run_id_2: second
				})
			);
		}
	};
	return service;
}

function reportedFailure(response: JsonResponse, message: string | undefined): DataSourceError {
	return new DataSourceError(
		message && /does not exist/i.test(message) ? 'not-found' : 'server',
		`${response.label}: ${message ?? 'the backend reported a failure'}`,
		{ status: response.status }
	);
}

/** The backend meant to refuse this (E26) but saves it; every source refuses it. */
export function assertConsistent(review: ReviewInput): void {
	if (review.noErrors && (review.outputError || review.softwareError)) {
		throw new DataSourceError(
			'invalid-data',
			'A review cannot say "no errors" and flag an error at the same time'
		);
	}
}

/** A positive whole number of results; anything else is the default. */
export function comparisonDepth(depth: number): number {
	return Number.isFinite(depth) && depth >= 1 ? Math.floor(depth) : DEFAULT_COMPARISON_DEPTH;
}

/**
 * Run IDs are timestamps (`2024-01-15-10-20-30`), evaluations sometimes with the input run as
 * prefix (`<run>-evaluated-run-<timestamp>`). Sorted by their timestamp; the backend sends them in
 * no defined order.
 */
function newestLast(ids: readonly string[]): string[] {
	const timestamp = (id: string) => id.split('-evaluated-run-').at(-1) ?? id;
	return [...new Set(ids)].sort((a, b) =>
		timestamp(a) < timestamp(b) ? -1 : timestamp(a) > timestamp(b) ? 1 : 0
	);
}

const isTrue = (value: unknown) => value === true || value === 1 || value === '1';

function toInspection(context: JsonObject): RunInspection {
	const files = context.optionalObject('files');
	const fileList = files?.has('file_list') ? files.raw('file_list') : [];
	const runtime = context.optionalObject('runtime');
	return {
		review: toReview(context.object('review')),
		files: (Array.isArray(fileList) ? fileList : []).filter(
			(line): line is string =>
				typeof line === 'string' && line.trim() !== '' && line.trim() !== NO_FILES
		),
		stdout: visible(context.raw('stdout')),
		stderr: visible(context.raw('stderr')),
		tiraLog: visible(context.raw('tira_log'), TIRA_LOG_STUB),
		runtime: runtime ? toRuntime(context.raw('runtime')) : {}
	};
}

function visible(value: unknown, ...placeholders: string[]): string | undefined {
	if (typeof value !== 'string' || value === HIDDEN || placeholders.includes(value))
		return undefined;
	return value;
}

function toRuntime(value: unknown): Record<string, string> {
	const runtime: Record<string, string> = {};
	for (const [key, entry] of Object.entries(isRecord(value) ? value : {})) {
		if ((typeof entry === 'string' && entry.trim()) || typeof entry === 'number') {
			runtime[key] = String(entry);
		}
	}
	return runtime;
}

function toReview(review: JsonObject): RunReview {
	const read = (camel: string, snake: string) => review.raw(camel) ?? review.raw(snake);
	const flag = (camel: string, snake: string) => isTrue(read(camel, snake));
	const text = (camel: string, snake: string) => {
		const value = read(camel, snake);
		return typeof value === 'string' && value.trim() ? value : undefined;
	};

	const noErrors = flag('noErrors', 'no_errors');
	const invalidOutput = flag('invalidOutput', 'invalid_output');
	const hasErrorOutput = flag('hasErrorOutput', 'has_error_output');
	const otherErrors = flag('otherErrors', 'other_errors');
	const flaggedErrors = invalidOutput || hasErrorOutput || otherErrors;
	const hasErrors = read('hasErrors', 'has_errors') ?? flaggedErrors;
	const hasNoErrors = read('hasNoErrors', 'has_no_errors') ?? !flaggedErrors;
	const reviewer = text('reviewer', 'reviewer');

	let state: ReviewState = 'unreviewed';
	if (reviewer && reviewer !== AUTOMATIC_REVIEWER) {
		state = noErrors && isTrue(hasNoErrors) && !isTrue(hasErrors) ? 'valid' : 'invalid';
	}
	return {
		state,
		noErrors,
		missingOutput: flag('missingOutput', 'missing_output'),
		extraneousOutput: flag('extraneousOutput', 'extraneous_output'),
		invalidOutput,
		hasErrorOutput,
		otherErrors,
		comment: text('comment', 'comment') ?? '',
		published: flag('published', 'published'),
		blinded: flag('blinded', 'blinded'),
		reviewer,
		reviewedAt: text('reviewDate', 'review_date')
	};
}

/** The keys of each command, the one of Docker software with a public image first. */
const COMMAND_KEYS: readonly (readonly [string, readonly string[]])[] = [
	['tira-run-export', ['tira_run_export', 'tira-run-export']],
	['tira-run', ['cli_command', 'tira-run-cli']],
	['python', ['python_command', 'tira-run-python']],
	['docker', ['docker_command', 'docker']]
];

function toDetails(context: JsonObject): RunDetails {
	const text = (...keys: string[]) => {
		for (const key of keys) {
			const value = context.raw(key);
			if (typeof value === 'string' && value.trim()) return value;
		}
		return undefined;
	};
	const commands: ReproductionCommand[] = [];
	for (const [id, keys] of COMMAND_KEYS) {
		const command = text(...keys);
		if (command) commands.push({ id, command });
	}
	const description = text('description');
	return {
		description: description === NO_DESCRIPTION ? undefined : description,
		commands,
		bibtex: text('references_bibtex')
	};
}
