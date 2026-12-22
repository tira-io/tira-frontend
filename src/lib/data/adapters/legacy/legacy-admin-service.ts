/**
 * `AdminService` for the current TIRA API (`/tira-admin/…`, `/api/count-of-…`, `/v1/admin/…`).
 *
 * Quirks handled here, besides those of `write-client.ts`:
 * - Creating and editing a task answer with the task as a JSON *string* in `context`.
 * - Creating a task ignores its IR settings, and creating a dataset ignores who can see it (test
 *   data is confidential, leaderboards are private). Both are applied with a second request, an
 *   edit, when they differ from what the backend sets.
 * - Editing a dataset creates a new Git repository for its evaluator unless the existing one is
 *   sent along, so the ID loaded with the dataset is sent back.
 * - A new dataset's ID is the given prefix plus a date and its split; the response names it.
 * - Deleting a dataset is a `GET` (E65), which only hides it (`is_deprecated`).
 * - The allowed teams of a task are one string, separated by whitespace.
 * - The counts and job lists are untyped in the specification. The fields read here are those of
 *   the backend (`HybridDatabase.get_count_of_*`, `v1/_admin.py`); records without them are
 *   skipped.
 */
import { isZipUrl } from '../../../zip.ts';
import type { AdminService } from '../../admin-service.ts';
import { DataSourceError } from '../../errors.ts';
import { buildUrl, expandPath, type ApiOptions } from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import type {
	DatasetEvaluator,
	DatasetSettings,
	DatasetSource,
	DatasetSplit,
	ManagedDataset,
	MissingReviews,
	RegisteredTeam,
	RunningJob,
	SoftwareExecution,
	TaskSettings,
	TeamSoftware,
	TrustedEvaluator,
	Worker
} from '../../model.ts';
import { legacyErrorMessage, type LegacyEnvelope } from './envelope.ts';
import { createLegacyWriteClient } from './write-client.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_ADMIN_ENDPOINTS = {
	/** E7 */ task: '/api/task/{task_id}',
	/** E17 */ dataset: '/api/dataset/{dataset_id}',
	/** E54 */ missingReviews: '/api/count-of-missing-reviews/{task_id}',
	/** E55 */ teamSubmissions: '/api/count-of-team-submissions/{task_id}',
	/** E56 */ teamSoftware: '/api/count-of-team-software/{task_id}',
	/** E57 */ softwareExecutions: '/api/count-of-team-software-executions/{task_id}',
	/** E58: the `vm_id` is unused; the current frontend sends `admin`. */
	workers: '/v1/admin/registered-workers/admin',
	/** E59: the `vm_id` is unused; the current frontend sends `admin`. */
	jobs: '/v1/admin/active-jobs/admin/{task_id}',
	/** E60 */ createTask: '/tira-admin/{organizer_id}/create-task',
	/** E61 */ editTask: '/tira-admin/edit-task/{task_id}',
	/** E62 */ addDataset: '/tira-admin/add-dataset/{task_id}',
	/** E63 */ editDataset: '/tira-admin/edit-dataset/{dataset_id}',
	/** E64 */ uploadDataset: '/tira-admin/upload-dataset/{task_id}/{dataset_id}/{dataset_type}',
	/** E65 */ deleteDataset: '/tira-admin/delete-dataset/{dataset_id}',
	/** E66 */ download: '/data-download/{dataset_type}/{input_type}/{dataset_id}.zip'
} as const;

/** What the current frontend sends when no evaluator is configured yet. */
const PLACEHOLDER_EVALUATOR = {
	image: 'ubuntu:18.04',
	command: "echo 'this is no real evaluator'"
};
/** Fields of the evaluator that the backend still requires but no longer uses. */
const OBSOLETE = 'obsolete';

const TRUSTED_EVALUATOR_TYPES: Record<string, TrustedEvaluator> = {
	'eval-5': 'retrieval',
	'eval-6': 'classification',
	'eval-7': 'generation'
};

/** Uploading a dataset (a ZIP) takes a while; the backend also extracts it before it answers. */
const UPLOAD_TIMEOUT_MS = 30 * 60_000;

export function createLegacyAdminService(options: ApiOptions): AdminService {
	const { http, protectedHttp, checked, successEnvelope } = createLegacyWriteClient(options);

	/** `context` of a successful response, or a `DataSourceError` if it has none. */
	async function getContext(path: string): Promise<{ context: JsonObject; label: string }> {
		const { envelope, label } = successEnvelope(await http.get(path));
		return { context: requireContext(envelope, label), label };
	}

	/** The rows of a list in `context`, skipping the ones without the expected fields. */
	async function getList<T>(
		path: string,
		key: string,
		toRow: (row: JsonObject) => T
	): Promise<T[]> {
		const { context, label } = await getContext(path);
		if (!context.has(key)) return [];
		const items = context.array(key, (item) => item);
		return skipInvalid(
			items,
			(item, itemPath) => toRow(JsonObject.from(item, itemPath)),
			`${label}: context.${key}`
		);
	}

	/** E60/E61 answer with the task as a JSON string in `context`, which the envelope rejects. */
	async function postTask(path: string, body: Record<string, unknown>): Promise<JsonObject> {
		const response = checked(await protectedHttp.post(path, { body }));
		const json = JsonObject.from(response.body, response.label);
		const status = json.raw('status');
		if (status === 1 || status === '1') {
			throw new DataSourceError(
				'server',
				`${response.label}: ${legacyErrorMessage(response.body) ?? 'the backend reported a failure'}`,
				{ status: response.status }
			);
		}
		const task = jsonValue(json.raw('context'));
		return JsonObject.from(isRecord(task) ? task : {}, `${response.label}: context`);
	}

	const service: AdminService = {
		async getTaskSettings(taskId) {
			const { context } = await getContext(
				expandPath(LEGACY_ADMIN_ENDPOINTS.task, { task_id: taskId })
			);
			return toTaskSettings(context.object('task'));
		},

		async createTask(organizerId, settings) {
			const path = expandPath(LEGACY_ADMIN_ENDPOINTS.createTask, { organizer_id: organizerId });
			const task = await postTask(path, taskRequest(settings, organizerId));
			const id = task.optionalNonEmptyString('task_id') ?? settings.id;
			// Creating ignores the IR settings; an edit applies them.
			if (settings.type === 'ir') {
				await afterCreation(`The task ${id} was created, but saving its IR settings failed`, () =>
					service.updateTask({ ...settings, id, organizerId })
				);
			}
			return id;
		},

		async updateTask(settings) {
			if (!settings.organizerId) {
				throw new DataSourceError('invalid-data', `The task ${settings.id} has no organizer`);
			}
			// E61 replaces the whole task: what the request leaves out is erased. So what the settings
			// do not cover is read right before and sent back.
			const { context } = await getContext(
				expandPath(LEGACY_ADMIN_ENDPOINTS.task, { task_id: settings.id })
			);
			const stored = context.object('task');
			const path = expandPath(LEGACY_ADMIN_ENDPOINTS.editTask, { task_id: settings.id });
			await postTask(path, {
				...taskRequest(settings, settings.organizerId),
				task_teams: teamsToStore(settings, stored).join('\n'),
				aggregated_results: stored.raw('aggregated_results') ?? null
			});
		},

		listDatasets: (taskId) =>
			getList(
				expandPath(LEGACY_ADMIN_ENDPOINTS.task, { task_id: taskId }),
				'datasets',
				toManagedDataset
			),

		async getDatasetSettings(datasetId) {
			const { context } = await getContext(
				expandPath(LEGACY_ADMIN_ENDPOINTS.dataset, { dataset_id: datasetId })
			);
			return toDatasetSettings(context.object('dataset'), context.optionalObject('evaluator'));
		},

		async createDataset(taskId, settings, source) {
			const path = expandPath(LEGACY_ADMIN_ENDPOINTS.addDataset, { task_id: taskId });
			const body = { ...datasetRequest({ ...settings, taskId }), ...sourceRequest(source) };
			const { envelope, label } = successEnvelope(await protectedHttp.post(path, { body }));
			const id = requireContext(envelope, label).nonEmptyString('dataset_id');

			// Creating sets the visibility from the split and keeps the leaderboard private.
			const isVisibilityAsCreated =
				settings.confidential === (settings.split === 'test') && !settings.leaderboardPublic;
			if (!isVisibilityAsCreated) {
				await afterCreation(
					`The dataset ${id} was created, but saving who can see it failed`,
					async () => {
						const created = await service.getDatasetSettings(id);
						await service.updateDataset({
							...settings,
							id,
							taskId,
							evaluatorRepositoryId: created.evaluatorRepositoryId
						});
					}
				);
			}
			return id;
		},

		async updateDataset(settings) {
			const path = expandPath(LEGACY_ADMIN_ENDPOINTS.editDataset, { dataset_id: settings.id });
			successEnvelope(await protectedHttp.post(path, { body: datasetRequest(settings) }));
		},

		async uploadDatasetFile(taskId, datasetId, part, file) {
			const form = new FormData();
			form.set('file', file);
			const path = expandPath(LEGACY_ADMIN_ENDPOINTS.uploadDataset, {
				task_id: taskId,
				dataset_id: datasetId,
				dataset_type: part === 'inputs' ? 'input' : 'truth'
			});
			successEnvelope(await protectedHttp.post(path, { body: form, timeoutMs: UPLOAD_TIMEOUT_MS }));
		},

		async deleteDataset(datasetId) {
			successEnvelope(
				await http.get(expandPath(LEGACY_ADMIN_ENDPOINTS.deleteDataset, { dataset_id: datasetId }))
			);
		},

		getDatasetDownloadUrl({ id, split }, part) {
			return buildUrl(
				options.baseUrl,
				expandPath(LEGACY_ADMIN_ENDPOINTS.download, {
					dataset_type: split,
					input_type: part === 'inputs' ? 'input-' : 'input-truth',
					dataset_id: id
				})
			);
		},

		listMissingReviews: (taskId) =>
			getList(
				expandPath(LEGACY_ADMIN_ENDPOINTS.missingReviews, { task_id: taskId }),
				'count_of_missing_reviews',
				toMissingReviews
			),

		listRegisteredTeams: async (taskId) =>
			mergeTeams(
				await getList(
					expandPath(LEGACY_ADMIN_ENDPOINTS.teamSubmissions, { task_id: taskId }),
					'count_of_team_submissions',
					toRegisteredTeam
				)
			),

		listTeamSoftware: (taskId) =>
			getList(
				expandPath(LEGACY_ADMIN_ENDPOINTS.teamSoftware, { task_id: taskId }),
				'count_of_team_software',
				toTeamSoftware
			),

		listSoftwareExecutions: (taskId) =>
			getList(
				expandPath(LEGACY_ADMIN_ENDPOINTS.softwareExecutions, { task_id: taskId }),
				'count_of_team_software_executions',
				toSoftwareExecution
			),

		listRunningJobs: (taskId) =>
			getList(expandPath(LEGACY_ADMIN_ENDPOINTS.jobs, { task_id: taskId }), 'jobs', toRunningJob),

		listWorkers: () => getList(LEGACY_ADMIN_ENDPOINTS.workers, 'active_workers', toWorker)
	};

	return service;
}

/** Runs the second request of a two-step write, saying what already happened if it fails. */
async function afterCreation(what: string, step: () => Promise<void>): Promise<void> {
	try {
		await step();
	} catch (cause) {
		throw new DataSourceError(
			cause instanceof DataSourceError ? cause.kind : 'server',
			`${what}: ${cause instanceof Error ? cause.message : String(cause)}`,
			{ cause }
		);
	}
}

function requireContext(envelope: LegacyEnvelope, label: string): JsonObject {
	if (!envelope.context) {
		throw new DataSourceError('invalid-response', `${label}: the response has no context`);
	}
	return envelope.context;
}

// --- Tasks -------------------------------------------------------------------------------------

function toTaskSettings(task: JsonObject): TaskSettings {
	return {
		id: task.nonEmptyString('task_id'),
		name: task.optionalString('task_name') ?? '',
		description: task.optionalString('task_description') ?? '',
		website: task.optionalString('web') ?? '',
		organizerId: task.optionalNonEmptyString('organizer_id'),
		type: task.optionalBoolean('is_ir_task') ? 'ir' : 'standard',
		featured: task.optionalBoolean('featured') ?? false,
		requireRegistration: task.optionalBoolean('require_registration') ?? false,
		requireGroups: task.optionalBoolean('require_groups') ?? false,
		restrictGroups: task.optionalBoolean('restrict_groups') ?? false,
		allowedTeams: splitTeams(task.optionalString('allowed_task_teams') ?? ''),
		helpCommand: task.optionalString('command_placeholder') ?? '',
		helpText: task.optionalString('command_description') ?? '',
		hideCliUpload: task.optionalBoolean('hide_upload_via_cli') ?? false,
		allowNetworkAccessOnRequest: task.optionalBoolean('allow_network_access_on_request') ?? false,
		irReranking: {
			image: task.optionalString('irds_re_ranking_image') ?? '',
			command: task.optionalString('irds_re_ranking_command') ?? '',
			resource: task.optionalString('irds_re_ranking_resource') ?? ''
		},
		advanced: {
			uploadFormFields: jsonValue(task.raw('upload_form_fields')),
			submissionTabs: jsonValue(task.raw('submission_tabs')),
			allowedHostnames: jsonValue(task.raw('allowed_hostnames')),
			taskExportMetadata: jsonValue(task.raw('task_export_metadata')),
			exportButtons: jsonValue(task.raw('export_buttons'))
		}
	};
}

/** `TaskRequest` of E60 and E61. */
function taskRequest(settings: TaskSettings, organizerId: string): Record<string, unknown> {
	const isIrTask = settings.type === 'ir';
	return {
		task_id: settings.id,
		name: settings.name.trim(),
		description: settings.description.trim(),
		website: settings.website.trim(),
		organizer: organizerId,
		featured: settings.featured,
		require_registration: settings.requireRegistration,
		require_groups: settings.requireGroups,
		restrict_groups: settings.restrictGroups,
		task_teams: settings.allowedTeams.join('\n'),
		help_command: settings.helpCommand,
		help_text: settings.helpText,
		hide_upload_via_cli: settings.hideCliUpload,
		allow_network_access_on_request: settings.allowNetworkAccessOnRequest,
		is_information_retrieval_task: isIrTask,
		irds_re_ranking_image: isIrTask ? settings.irReranking.image : '',
		irds_re_ranking_command: isIrTask ? settings.irReranking.command : '',
		irds_re_ranking_resource: isIrTask ? settings.irReranking.resource : '',
		upload_form_fields: settings.advanced.uploadFormFields ?? null,
		submission_tabs: settings.advanced.submissionTabs ?? null,
		allowed_hostnames: settings.advanced.allowedHostnames ?? null,
		task_export_metadata: settings.advanced.taskExportMetadata ?? null,
		export_buttons: settings.advanced.exportButtons ?? null
	};
}

/**
 * The backend stores the teams that registered for an open task in the same list as the teams that
 * may register for a closed one. Teams can register while the form is open, so for an open task the
 * stored ones are always kept.
 */
function teamsToStore(settings: TaskSettings, stored: JsonObject): string[] {
	if (settings.restrictGroups) return [...settings.allowedTeams];
	const registered = splitTeams(stored.optionalString('allowed_task_teams') ?? '');
	return [...new Set([...registered, ...settings.allowedTeams])];
}

function splitTeams(teams: string): string[] {
	return teams.split(/\s+/).filter(Boolean);
}

/** A JSON setting, which older backends send as text; absent (`null`) is `undefined`. */
function jsonValue(value: unknown): unknown {
	if (value === null || value === undefined || value === '') return undefined;
	if (typeof value !== 'string') return value;
	try {
		return JSON.parse(value);
	} catch {
		return value;
	}
}

// --- Datasets ----------------------------------------------------------------------------------

function toDatasetSettings(
	dataset: JsonObject,
	evaluator: JsonObject | undefined
): DatasetSettings {
	const id = dataset.nonEmptyString('dataset_id');
	const listing = dataset.raw('file_listing');
	return {
		id,
		name: dataset.optionalString('display_name') ?? id,
		taskId: dataset.optionalString('task') ?? '',
		split: splitOf(id),
		description: dataset.optionalString('description') ?? '',
		confidential: dataset.optionalBoolean('is_confidential') ?? true,
		visibleToParticipants: dataset.optionalBoolean('is_visible_to_participants') ?? true,
		leaderboardPublic: dataset.optionalBoolean('leaderboard_is_public') ?? false,
		autoUnblindRuns: dataset.optionalBoolean('auto_unblind_runs') ?? false,
		autoUnblindEvaluations: dataset.optionalBoolean('auto_unblind_evaluation') ?? false,
		uploadName: dataset.optionalString('default_upload_name') ?? '',
		format: formats(dataset.raw('format')),
		formatConfiguration: jsonText(dataset.raw('format_configuration')),
		truthFormat: formats(dataset.raw('truth_format')),
		truthFormatConfiguration: jsonText(dataset.raw('truth_format_configuration')),
		irDatasetsId: dataset.optionalString('ir_datasets_id') ?? '',
		chatnoirId: dataset.optionalString('chatnoir_id') ?? '',
		irDatasetsImport: {
			image: dataset.optionalString('irds_docker_image') ?? '',
			command: dataset.optionalString('irds_import_command') ?? '',
			truthCommand: dataset.optionalString('irds_import_truth_command') ?? ''
		},
		evaluator: toEvaluator(dataset, evaluator),
		evaluatorRepositoryId: evaluator ? stringOf(evaluator.raw('git_repository_id')) : undefined,
		hasData: Array.isArray(listing)
			? listing.length > 0
			: isRecord(listing)
				? Object.keys(listing).length > 0
				: undefined
	};
}

/** A dataset in `context.datasets` of E7. */
function toManagedDataset(dataset: JsonObject): ManagedDataset {
	const id = dataset.nonEmptyString('dataset_id');
	const split = splitOf(id);
	return {
		id,
		name: dataset.optionalNonEmptyString('display_name') ?? id,
		split,
		confidential: dataset.optionalBoolean('is_confidential') ?? split === 'test',
		leaderboardPublic: dataset.optionalBoolean('leaderboard_is_public')
	};
}

/** A dataset does not name its split, but its ID ends with it (`…-training`, `…-test`). */
function splitOf(id: string): DatasetSplit {
	return id.endsWith('-training') ? 'training' : 'test';
}

function toEvaluator(dataset: JsonObject, evaluator: JsonObject | undefined): DatasetEvaluator {
	const trusted = TRUSTED_EVALUATOR_TYPES[dataset.optionalString('evaluation_type') ?? ''];
	if (trusted) {
		return {
			kind: 'trusted',
			evaluator: trusted,
			measures: dataset.nonEmptyStrings('trusted_measures'),
			additionalArgs: jsonText(dataset.raw('additional_args'))
		};
	}
	const image = evaluator?.optionalString('git_runner_image')?.trim() ?? '';
	const command = evaluator?.optionalString('git_runner_command')?.trim() ?? '';
	const isPlaceholder =
		image === PLACEHOLDER_EVALUATOR.image && command === PLACEHOLDER_EVALUATOR.command;
	if (!image || isPlaceholder) return { kind: 'none' };
	return { kind: 'docker', image, command };
}

/** `DatasetRequest` of E62 and E63. */
function datasetRequest(settings: DatasetSettings): Record<string, unknown> {
	const { evaluator } = settings;
	const docker =
		evaluator.kind === 'docker'
			? { image: evaluator.image, command: evaluator.command }
			: PLACEHOLDER_EVALUATOR;
	return {
		dataset_id: settings.id,
		name: settings.name.trim(),
		task: settings.taskId,
		type: settings.split,
		description: settings.description,
		upload_name: settings.uploadName.trim(),
		is_confidential: settings.confidential,
		publish: !settings.confidential,
		is_visible_to_participants: settings.visibleToParticipants,
		leaderboard_is_public: settings.leaderboardPublic,
		auto_unblind_runs: settings.autoUnblindRuns,
		auto_unblind_evaluation: settings.autoUnblindEvaluations,
		ir_datasets_id: settings.irDatasetsId.trim(),
		chatnoir_id: settings.chatnoirId.trim(),
		irds_docker_image: settings.irDatasetsImport.image.trim(),
		irds_import_command: settings.irDatasetsImport.command.trim(),
		irds_import_truth_command: settings.irDatasetsImport.truthCommand.trim(),
		...(settings.format.length > 0 ? { format: settings.format } : {}),
		...(settings.truthFormat.length > 0 ? { truth_format: settings.truthFormat } : {}),
		...(settings.formatConfiguration.trim()
			? { format_configuration: settings.formatConfiguration }
			: {}),
		...(settings.truthFormatConfiguration.trim()
			? { truth_format_configuration: settings.truthFormatConfiguration }
			: {}),
		// A trusted evaluator is chosen by sending its measures; without them it is a Git runner.
		...(evaluator.kind === 'trusted'
			? {
					trusted_measures: evaluator.measures,
					...(evaluator.additionalArgs.trim() ? { additional_args: evaluator.additionalArgs } : {})
				}
			: {}),
		is_git_runner: true,
		git_runner_image: docker.image,
		git_runner_command: docker.command,
		// Without the existing repository, every edit would create a new one.
		use_existing_repository: !!settings.evaluatorRepositoryId,
		git_repository_id: settings.evaluatorRepositoryId ?? '',
		command: OBSOLETE,
		working_directory: OBSOLETE,
		evaluator_command: OBSOLETE,
		evaluator_image: OBSOLETE,
		evaluator_working_directory: OBSOLETE
	};
}

function sourceRequest(source: DatasetSource): Record<string, unknown> {
	if (source.kind !== 'zenodo') return {};
	const { inputs, truths } = source;
	return {
		systemUrlHandle: inputs.url.trim(),
		truthUrlHandle: truths.url.trim(),
		...(isZipUrl(inputs.url)
			? { systemUrlDirectory: inputs.directory.trim() }
			: { systemFileRename: inputs.renameTo.trim() }),
		...(isZipUrl(truths.url)
			? { truthUrlDirectory: truths.directory.trim() }
			: { truthFileRename: truths.renameTo.trim() })
	};
}

function formats(value: unknown): string[] {
	const decoded = jsonValue(value);
	if (typeof decoded === 'string') return decoded.trim() ? [decoded.trim()] : [];
	if (!Array.isArray(decoded)) return [];
	return decoded.filter((item): item is string => typeof item === 'string' && !!item.trim());
}

/** A JSON setting as the text the form edits; empty for none. */
function jsonText(value: unknown): string {
	const decoded = jsonValue(value);
	if (decoded === undefined) return '';
	if (typeof decoded === 'string') return decoded;
	if (isRecord(decoded) && Object.keys(decoded).length === 0) return '';
	return JSON.stringify(decoded, null, 2);
}

function stringOf(value: unknown): string | undefined {
	if (typeof value === 'number') return String(value);
	return typeof value === 'string' && value.trim() ? value : undefined;
}

// --- Overviews ---------------------------------------------------------------------------------

/** SQL sums arrive as numbers or numeric strings, depending on the database driver. */
function countOf(row: JsonObject, key: string): number {
	const value = row.raw(key);
	const number = typeof value === 'string' ? Number(value) : value;
	if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) {
		throw new DataSourceError(
			'invalid-response',
			`${row.path}.${key}: expected a count, got ${String(value)}`
		);
	}
	return Math.round(number);
}

function toMissingReviews(row: JsonObject): MissingReviews {
	return {
		datasetId: row.nonEmptyString('dataset_id'),
		unreviewed: countOf(row, 'to_review'),
		submissions: countOf(row, 'submissions')
	};
}

function toRegisteredTeam(row: JsonObject): RegisteredTeam {
	return {
		team: row.nonEmptyString('team'),
		hasToken: row.optionalBoolean('token') ?? false,
		reviewed: countOf(row, 'reviewed'),
		unreviewed: countOf(row, 'to_review'),
		total: countOf(row, 'total'),
		url: httpUrlOrUndefined(row.optionalString('link'))
	};
}

/**
 * One row per team. E55 can list a team twice: its rows for teams with a token but no runs take
 * the team name of a leftover loop variable (`get_count_of_team_submissions` appends `team`, not
 * `vm`), so the last allowed team repeats. Such rows are merged: counts add up, a token or link of
 * any row counts.
 */
export function mergeTeams(rows: readonly RegisteredTeam[]): RegisteredTeam[] {
	const byTeam = new Map<string, RegisteredTeam>();
	for (const row of rows) {
		const seen = byTeam.get(row.team);
		byTeam.set(
			row.team,
			seen
				? {
						team: row.team,
						hasToken: seen.hasToken || row.hasToken,
						reviewed: seen.reviewed + row.reviewed,
						unreviewed: seen.unreviewed + row.unreviewed,
						total: seen.total + row.total,
						url: seen.url ?? row.url
					}
				: row
		);
	}
	return [...byTeam.values()];
}

function toTeamSoftware(row: JsonObject): TeamSoftware {
	return {
		team: row.nonEmptyString('team'),
		softwareCount: countOf(row, 'software_count'),
		deletedSoftwareCount: countOf(row, 'deleted_software_count'),
		url: httpUrlOrUndefined(row.optionalString('link'))
	};
}

function toSoftwareExecution(row: JsonObject): SoftwareExecution {
	return {
		team: row.nonEmptyString('team'),
		software: row.optionalString('software') ?? '',
		softwareId: stringOf(row.raw('software_id')) ?? '',
		datasets: countOf(row, 'executed_on_unique_datasets'),
		runs: countOf(row, 'executed_on_datasets'),
		url: httpUrlOrUndefined(row.optionalString('link'))
	};
}

function toWorker(row: JsonObject): Worker {
	const tasks = row.raw('tasks');
	const uptime = row.raw('uptime');
	return {
		name: row.nonEmptyString('name'),
		uptime: typeof uptime === 'number' && uptime >= 0 ? uptime : undefined,
		queues: stringList(jsonValue(row.raw('queues'))),
		runningJobs: Array.isArray(tasks) ? tasks.length : 0,
		finishedJobs: sumOfCounts(jsonValue(row.raw('total')))
	};
}

/** `details` is JSON text: where the job is (`execution`), when it started and what it wrote. */
function toRunningJob(row: JsonObject): RunningJob {
	const details = jsonValue(row.raw('details'));
	const json = isRecord(details) ? JsonObject.from(details, `${row.path}.details`) : undefined;
	const execution = json?.raw('execution');
	const isRunning =
		isRecord(execution) && execution['running'] !== undefined && execution['running'] !== null;
	const isScheduled = isRecord(execution) && execution['scheduling'] !== undefined;
	const startedAt = json?.raw('started_at');
	const output = json?.raw('stdOutput');
	return {
		id: row.nonEmptyString('uuid'),
		team: row.nonEmptyString('vm_id'),
		datasetId: row.nonEmptyString('dataset_id'),
		state: isRunning ? 'running' : isScheduled ? 'scheduled' : undefined,
		startedAt: typeof startedAt === 'string' && startedAt.trim() ? startedAt : undefined,
		output: typeof output === 'string' && output.trim() ? output : undefined
	};
}

function stringList(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((item) => {
		if (typeof item === 'string') return [item];
		// Celery describes a queue as `{ name, … }`.
		if (isRecord(item) && typeof item['name'] === 'string') return [item['name']];
		return [];
	});
}

/** Celery's `total` counts finished jobs per kind of job. */
function sumOfCounts(value: unknown): number | undefined {
	if (!isRecord(value)) return undefined;
	return Object.values(value).reduce<number>(
		(sum, count) => sum + (typeof count === 'number' ? count : 0),
		0
	);
}
