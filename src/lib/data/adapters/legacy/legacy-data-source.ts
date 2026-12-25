/**
 * `DataSource` for the current TIRA API.
 *
 * Quirks handled here, so nothing outside this folder has to know them:
 * - Most endpoints wrap their payload in `{ status, context }` and report errors as HTTP 200.
 * - A missing task is HTTP 200 with `status: 1` and no `context.task`.
 * - "Forbidden" is answered with HTTP 405.
 * - The TIREx snippet (E67) reports an unknown component as HTTP 200 with `status: 1`, and a
 *   component without snippet as an empty string; both mean "no snippet".
 */
import type { DataSource } from '../../data-source.ts';
import { DataSourceError } from '../../errors.ts';
import type { Task, TaskDataset } from '../../model.ts';
import { assertOk, createHttpClient, expandPath, type ApiOptions } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { once, oncePer } from '../../internal/once.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import { decodeDatasetV1, toDataset, toDatasetList } from '../shared/dataset-v1.ts';
import { eventsFromFiles } from '../shared/events.ts';
import { toLegacyIrComponents } from '../shared/ir-components.ts';
import { toLeaderboard } from '../shared/leaderboard.ts';
import { decodeServerInfo, toStatistics } from '../shared/server-info.ts';
import { getPublicSystem, listPublicSystems } from '../shared/system.ts';
import { decodeEnvelope, legacyErrorMessage, type LegacyEnvelope } from './envelope.ts';
import { decodeLegacyTask, toTask } from './task.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_ENDPOINTS = {
	/** E2 */ serverInfo: '/info',
	/** E6 */ tasks: '/api/task-list',
	/** E7 */ task: '/api/task/{task_id}',
	/** E18 */ datasets: '/v1/datasets/all',
	/** E19 */ dataset: '/v1/datasets/view/{dataset_id}',
	/** E20 */ leaderboard: '/api/evaluations/{task_id}/{dataset_id}',
	/** E72 */ systems: '/v1/systems/all',
	/** E73 */ system: '/v1/systems/{team}/{system}',
	/** E68 */ irComponents: '/api/tirex-components',
	/** E67, with the query `component` */ irComponentSnippet: '/api/tirex-snippet'
} as const;

export function createLegacyApiDataSource({
	baseUrl,
	fetch,
	credentials = 'include'
}: ApiOptions): DataSource {
	// With the session, like the old frontend on the API's origin: some lists depend on the viewer.
	const http = createHttpClient({ baseUrl, fetch, credentials });

	async function get(path: string) {
		const response = await http.get(path);
		if (response.status === 405) {
			throw new DataSourceError('forbidden', `${response.label}: access denied (HTTP 405)`, {
				status: 405
			});
		}
		return response;
	}

	async function getEnvelope(path: string): Promise<{ envelope: LegacyEnvelope; label: string }> {
		const response = await get(path);
		assertOk(response, legacyErrorMessage);
		return { envelope: decodeEnvelope(response.body, response.label), label: response.label };
	}

	const listTasks = once(async (): Promise<Task[]> => {
		const { envelope, label } = await getEnvelope(LEGACY_ENDPOINTS.tasks);
		const context = envelope.context;
		if (!context?.has('task_list')) throw missingPayload(label, 'task_list', envelope);
		const items = context.array('task_list', (item) => item);
		return skipInvalid(
			items,
			(item, path) => toTask(decodeLegacyTask(item, path)),
			`${context.path}.task_list`
		);
	});

	/** E7: the task and the datasets the caller may see. Shared by `getTask` and `listTaskDatasets`. */
	const taskDetails = oncePer((taskId: string) =>
		getEnvelope(expandPath(LEGACY_ENDPOINTS.task, { task_id: taskId }))
	);

	const allDatasets = once(async () => {
		const response = await get(LEGACY_ENDPOINTS.datasets);
		assertOk(response, legacyErrorMessage);
		return toDatasetList(response.body, response.label);
	});

	return {
		listTasks,

		async getTask(id) {
			const { envelope, label } = await taskDetails(id);
			const context = envelope.context;
			if (context?.has('task')) {
				return toTask(decodeLegacyTask(context.raw('task'), `${context.path}.task`));
			}
			if (envelope.failed) return undefined;
			throw missingPayload(label, 'task', envelope);
		},

		listDatasets: allDatasets,

		/** From the same E7 response as `getTask`: a task page makes one request for both. */
		async listTaskDatasets(taskId) {
			const { envelope } = await taskDetails(taskId);
			const context = envelope.context;
			if (!context?.has('task') || !context.has('datasets')) return [];
			const items = context.array('datasets', (item) => item);
			return skipInvalid(items, toTaskDataset, `${context.path}.datasets`);
		},

		async getDataset(id) {
			const response = await get(expandPath(LEGACY_ENDPOINTS.dataset, { dataset_id: id }));
			if (response.status === 404) return undefined;
			assertOk(response, legacyErrorMessage);
			const dto = decodeDatasetV1(response.body, response.label);
			return dto.is_deprecated ? undefined : toDataset(dto, response.label);
		},

		async getStatistics() {
			const response = await get(LEGACY_ENDPOINTS.serverInfo);
			assertOk(response, legacyErrorMessage);
			const info = decodeServerInfo(response.body, response.label);
			return toStatistics(info, { tasks: listTasks, datasets: allDatasets });
		},

		async getLeaderboard(taskId, datasetId) {
			const path = expandPath(LEGACY_ENDPOINTS.leaderboard, {
				task_id: taskId,
				dataset_id: datasetId
			});
			const { envelope, label } = await getEnvelope(path);
			return toLeaderboard(envelope, label, { datasetId, baseUrl });
		},

		listSystems: once(() => listPublicSystems(get, LEGACY_ENDPOINTS.systems, legacyErrorMessage)),

		getSystem: (team, name) =>
			getPublicSystem(get, LEGACY_ENDPOINTS.system, { team, system: name }, legacyErrorMessage),

		listIrComponents: once(async () => {
			const { envelope, label } = await getEnvelope(LEGACY_ENDPOINTS.irComponents);
			const context = envelope.context;
			if (!context?.has('tirex_components'))
				throw missingPayload(label, 'tirex_components', envelope);
			return toLegacyIrComponents(
				context.raw('tirex_components'),
				`${context.path}.tirex_components`
			);
		}),

		async getIrComponentSnippet(tirexSubmissionId) {
			const response = await http.get(LEGACY_ENDPOINTS.irComponentSnippet, {
				component: tirexSubmissionId
			});
			assertOk(response, legacyErrorMessage);
			const envelope = decodeEnvelope(response.body, response.label);
			if (envelope.failed) return undefined;
			const snippet = envelope.context?.optionalString('snippet');
			if (snippet === undefined) throw missingPayload(response.label, 'snippet', envelope);
			return snippet.trim() ? snippet : undefined;
		},

		...eventsFromFiles
	};
}

/** E7 sends `{ dataset_id, display_name }` per dataset; no visibility. */
function toTaskDataset(value: unknown, path: string): TaskDataset {
	const json = JsonObject.from(value, path);
	const id = json.nonEmptyString('dataset_id');
	return { id, name: json.optionalNonEmptyString('display_name') ?? id };
}

function missingPayload(label: string, key: string, envelope: LegacyEnvelope): DataSourceError {
	const reason = envelope.message ?? `the response has no context.${key}`;
	return new DataSourceError(
		envelope.failed ? 'server' : 'invalid-response',
		`${label}: ${reason}`
	);
}
