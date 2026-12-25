/**
 * `DataSource` for the planned TIRA 1.0 REST API: the operations tagged `v1 target specification`.
 * It follows the target specification, not today's partial
 * implementation, but stays robust where the implementation still differs (see `pagination.ts`).
 *
 * Differences to the legacy API handled here:
 * - Lists use cursor pagination and answer an empty page with 204.
 * - Errors are problem+json (`V1ProblemJSON`) with proper HTTP status codes.
 * - Tasks have no counts and no `featured` flag; dataset counts are derived from `/v1/datasets`.
 */
import type { DataSource } from '../../data-source.ts';
import { DataSourceError } from '../../errors.ts';
import type { Dataset } from '../../model.ts';
import {
	assertOk,
	createHttpClient,
	expandPath,
	type ApiOptions,
	type QueryParams
} from '../../internal/http.ts';
import { readArray } from '../../internal/json.ts';
import { once } from '../../internal/once.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import { decodeEnvelope, legacyErrorMessage } from '../legacy/envelope.ts';
import { decodeDatasetV1, toDataset, toDatasets } from '../shared/dataset-v1.ts';
import { eventsFromFiles } from '../shared/events.ts';
import { toV1IrComponents } from '../shared/ir-components.ts';
import { toLeaderboard } from '../shared/leaderboard.ts';
import { decodeServerInfo, toStatistics } from '../shared/server-info.ts';
import { getPublicSystem, listPublicSystems } from '../shared/system.ts';
import { DEFAULT_PAGE_SIZE, fetchAllPages } from './pagination.ts';
import { problemMessage } from './problem.ts';
import { decodeV1Task, toTask } from './task.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const V1_ENDPOINTS = {
	/** E2, also part of the target specification */ serverInfo: '/info',
	/** V18 */ tasks: '/v1/tasks',
	/** V20 */ task: '/v1/tasks/{taskId}',
	/** V02 */ datasets: '/v1/datasets',
	/** V04 */ dataset: '/v1/datasets/{datasetId}',
	/**
	 * TODO:E20. The target specification has `/v1/tasks/{taskId}/evaluations`, but defines no response
	 * format for it and notes that the leaderboard (measures, sorting, visibility, links) has no v1
	 * equivalent. Until it does, the v1 source reads the leaderboard endpoint the merged
	 * specification still contains.
	 */
	leaderboard: '/api/evaluations/{task_id}/{dataset_id}',
	/**
	 * TODO:E72/E73. The target specification has no cross-task catalog of public systems and no
	 * system details. Until it does, the v1 source reads the endpoints of the merged specification,
	 * which the same server serves below `/v1`.
	 */
	systems: '/v1/systems/all',
	system: '/v1/systems/{team}/{system}',
	/**
	 * V27. The target specification defines no response format; this reads the one proposed in
	 * `docs/v1-proposal/tirex.md` (PROPOSAL T1): `{ components: IrComponent[] }` as camelCase JSON.
	 */
	irComponents: '/v1/tirex/components',
	/** V28: the snippet as `text/plain`; `componentId` is the component's `tirexSubmissionId` (PROPOSAL T2). */
	irComponentSnippet: '/v1/tirex/components/{componentId}/snippet'
} as const;

export interface V1ApiOptions extends ApiOptions {
	readonly pageSize?: number;
}

export function createV1ApiDataSource({
	baseUrl,
	fetch,
	credentials = 'include',
	pageSize = DEFAULT_PAGE_SIZE
}: V1ApiOptions): DataSource {
	// With the session, like a same-origin deployment: what is visible may depend on the viewer.
	const http = createHttpClient({ baseUrl, fetch, credentials });
	const get = (path: string) => http.get(path);

	/**
	 * Fetches all pages of a list as raw items. Records are decoded afterwards, so an invalid one
	 * can be skipped without breaking the pagination.
	 */
	async function getList(path: string, query: QueryParams, idKey: string): Promise<unknown[]> {
		return fetchAllPages(
			async ({ cursor, limit }) => {
				const response = await http.get(path, { ...query, cursor, limit });
				if (response.status === 204) return [];
				assertOk(response, problemMessage);
				return readArray(response.body, response.label, (item) => item);
			},
			(item) => cursorOf(item, idKey, path),
			pageSize
		);
	}

	async function getDatasets(query: QueryParams = {}): Promise<Dataset[]> {
		const items = await getList(V1_ENDPOINTS.datasets, query, 'dataset_id');
		return toDatasets(items, `GET ${V1_ENDPOINTS.datasets}`);
	}

	const listDatasets = once(() => getDatasets());

	const listTasks = once(async () => {
		const [items, datasets] = await Promise.all([
			getList(V1_ENDPOINTS.tasks, {}, 'id'),
			listDatasets()
		]);
		const datasetCounts = countBy(datasets, (dataset) => dataset.task.id);
		return skipInvalid(items, decodeV1Task, `GET ${V1_ENDPOINTS.tasks}`).map((task) =>
			toTask(task, { datasetCount: datasetCounts.get(task.id) ?? 0 })
		);
	});

	return {
		listTasks,

		async getTask(id) {
			const response = await http.get(expandPath(V1_ENDPOINTS.task, { taskId: id }));
			if (response.status === 404) return undefined;
			assertOk(response, problemMessage);
			const task = decodeV1Task(response.body, response.label);

			// Filter again locally: the current implementation ignores `filter[taskId]`.
			const datasets = await getDatasets({ 'filter[taskId]': task.id });
			const datasetCount = datasets.filter((dataset) => dataset.task.id === task.id).length;
			return toTask(task, { datasetCount });
		},

		listDatasets,

		async listTaskDatasets(taskId) {
			// Filter again locally: the current implementation ignores `filter[taskId]`.
			const datasets = await getDatasets({ 'filter[taskId]': taskId });
			return datasets
				.filter((dataset) => dataset.task.id === taskId)
				.map(({ id, name, visibility }) => ({ id, name, visibility }));
		},

		async getDataset(id) {
			const response = await http.get(expandPath(V1_ENDPOINTS.dataset, { datasetId: id }));
			if (response.status === 404) return undefined;
			assertOk(response, problemMessage);
			const dto = decodeDatasetV1(response.body, response.label);
			return dto.is_deprecated ? undefined : toDataset(dto, response.label);
		},

		async getStatistics() {
			const response = await http.get(V1_ENDPOINTS.serverInfo);
			assertOk(response, problemMessage);
			const info = decodeServerInfo(response.body, response.label);
			return toStatistics(info, { tasks: listTasks, datasets: listDatasets });
		},

		async getLeaderboard(taskId, datasetId) {
			const response = await http.get(
				expandPath(V1_ENDPOINTS.leaderboard, { task_id: taskId, dataset_id: datasetId })
			);
			assertOk(response, legacyErrorMessage);
			const envelope = decodeEnvelope(response.body, response.label);
			return toLeaderboard(envelope, response.label, { datasetId, baseUrl });
		},

		// Not DRF views: errors are legacy `{ status, message }` bodies, not problem+json.
		listSystems: once(() => listPublicSystems(get, V1_ENDPOINTS.systems, legacyErrorMessage)),

		getSystem: (team, name) =>
			getPublicSystem(get, V1_ENDPOINTS.system, { team, system: name }, legacyErrorMessage),

		listIrComponents: once(async () => {
			const response = await http.get(V1_ENDPOINTS.irComponents);
			if (response.status === 204) return [];
			assertOk(response, problemMessage);
			return toV1IrComponents(response.body, response.label);
		}),

		async getIrComponentSnippet(tirexSubmissionId) {
			const response = await http.get(
				expandPath(V1_ENDPOINTS.irComponentSnippet, { componentId: tirexSubmissionId })
			);
			if (response.status === 404 || response.status === 204) return undefined;
			assertOk(response, problemMessage);
			if (typeof response.body !== 'string') {
				throw new DataSourceError(
					'invalid-response',
					`${response.label}: expected the snippet as plain text`
				);
			}
			return response.body.trim() ? response.body : undefined;
		},

		...eventsFromFiles
	};
}

/** The ID of the item that starts the next page. Without it, the list cannot be continued. */
function cursorOf(item: unknown, idKey: string, path: string): string {
	const record = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
	const id = record[idKey] ?? record.id;
	if (typeof id === 'string' && id.trim()) return id;
	throw new DataSourceError(
		'invalid-response',
		`GET ${path}: the first item of the next page has no ${idKey}, so the list cannot be continued`
	);
}

function countBy<T>(items: readonly T[], key: (item: T) => string): Map<string, number> {
	const counts = new Map<string, number>();
	for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
	return counts;
}
