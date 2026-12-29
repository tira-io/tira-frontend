/**
 * `DataSource` for the TIRA REST API v1
 * (https://docs.tira.io/development/specification/restapi/index.html).
 *
 * The API has tasks, datasets and organizations. Everything else (leaderboards, public systems, the
 * TIREx components) still comes from the current API, and so do the details of a task that v1 lacks.
 * Replace a method here once its v1 operation exists.
 */
import type { DataSource } from '../../data-source.ts';
import { DataSourceError } from '../../errors.ts';
import { assertOk, expandPath } from '../../internal/http.ts';
import { once } from '../../internal/once.ts';
import type { Dataset } from '../../model.ts';
import { decodeServerInfo, toStatistics } from '../shared/server-info.ts';
import { toDataset } from './dataset.ts';
import {
	createJsonApiClient,
	fetchCollection,
	fetchResource,
	type V1ApiOptions
} from './json-api.ts';
import { toTask } from './task.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const V1_ENDPOINTS = {
	/** Not versioned, and plain JSON. */
	serverInfo: '/info',
	tasks: '/v1/tasks',
	task: '/v1/tasks/{id}',
	datasets: '/v1/datasets',
	dataset: '/v1/datasets/{id}'
} as const;

export interface V1DataSourceOptions extends V1ApiOptions {
	/** The current API, for what v1 lacks. */
	readonly legacy: DataSource;
}

export function createV1ApiDataSource({ legacy, ...api }: V1DataSourceOptions): DataSource {
	const http = createJsonApiClient(api);

	const listTasks = once(() =>
		fetchCollection(http, V1_ENDPOINTS.tasks, { include: 'organizer' }, toTask)
	);

	const listDatasets = once(() =>
		fetchCollection(http, V1_ENDPOINTS.datasets, { include: 'task' }, toDataset)
	);

	/** The API answers 400 if the task to filter by does not exist. */
	async function datasetsOf(taskId: string): Promise<Dataset[]> {
		const query = { include: 'task', 'filter[task]': taskId };
		try {
			return await fetchCollection(http, V1_ENDPOINTS.datasets, query, toDataset);
		} catch (reason) {
			if (reason instanceof DataSourceError && reason.status === 400) return [];
			throw reason;
		}
	}

	return {
		...legacy,

		listTasks,

		/**
		 * Fails if the current API does: without the submission options, the page would offer ways to
		 * submit that the organizers have closed.
		 */
		async getTask(id) {
			const [resource, details] = await Promise.all([
				fetchResource(http, expandPath(V1_ENDPOINTS.task, { id }), { include: 'organizer' }),
				legacy.getTask(id)
			]);
			if (!resource) return undefined;
			const task = toTask(resource);
			return {
				...task,
				type: details?.type ?? task.type,
				year: details?.year,
				datasetCount: details?.datasetCount,
				submissionCount: details?.submissionCount,
				submissionOptions: details?.submissionOptions
			};
		},

		listDatasets,

		async listTaskDatasets(taskId) {
			const datasets = await datasetsOf(taskId);
			return datasets.map(({ id, name, visibility }) => ({ id, name, visibility }));
		},

		async getDataset(id) {
			const path = expandPath(V1_ENDPOINTS.dataset, { id });
			const resource = await fetchResource(http, path, { include: 'task' });
			return resource && toDataset(resource, `GET ${path}`);
		},

		async getStatistics() {
			const response = assertOk(await http.get(V1_ENDPOINTS.serverInfo));
			const info = decodeServerInfo(response.body, response.label);
			return toStatistics(info, { tasks: listTasks, datasets: listDatasets });
		}
	};
}
