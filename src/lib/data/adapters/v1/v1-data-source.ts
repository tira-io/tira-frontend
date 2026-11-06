/**
 * `DataSource` for the planned TIRA 1.0 REST API: the operations tagged `v1 target specification`
 * in `new_merged_tira_specification.yml`. It follows the target specification, not today's partial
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
	type Fetch,
	type QueryParams
} from '../../internal/http.ts';
import { readArray } from '../../internal/json.ts';
import { once } from '../../internal/once.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import { decodeDatasetV1, toDataset, toDatasets } from '../shared/dataset-v1.ts';
import { decodeServerInfo, toStatistics } from '../shared/server-info.ts';
import { DEFAULT_PAGE_SIZE, fetchAllPages } from './pagination.ts';
import { problemMessage } from './problem.ts';
import { decodeV1Task, toTask } from './task.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
export const V1_ENDPOINTS = {
	/** E2, also part of the target specification */ serverInfo: '/info',
	/** V18 */ tasks: '/v1/tasks',
	/** V20 */ task: '/v1/tasks/{taskId}',
	/** V02 */ datasets: '/v1/datasets',
	/** V04 */ dataset: '/v1/datasets/{datasetId}'
} as const;

export interface V1ApiOptions {
	readonly baseUrl: string;
	readonly fetch: Fetch;
	readonly pageSize?: number;
}

export function createV1ApiDataSource({
	baseUrl,
	fetch,
	pageSize = DEFAULT_PAGE_SIZE
}: V1ApiOptions): DataSource {
	const http = createHttpClient({ baseUrl, fetch });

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
		}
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
