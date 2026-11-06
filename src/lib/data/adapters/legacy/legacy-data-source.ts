/**
 * `DataSource` for the current TIRA API (`current_tira_frontend_specification.yml`).
 *
 * Quirks handled here, so nothing outside this folder has to know them:
 * - Most endpoints wrap their payload in `{ status, context }` and report errors as HTTP 200.
 * - A missing task is HTTP 200 with `status: 1` and no `context.task`.
 * - "Forbidden" is answered with HTTP 405.
 */
import type { DataSource } from '../../data-source.ts';
import { DataSourceError } from '../../errors.ts';
import type { Task } from '../../model.ts';
import { assertOk, createHttpClient, expandPath, type Fetch } from '../../internal/http.ts';
import { once } from '../../internal/once.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import { decodeDatasetV1, toDataset, toDatasetList } from '../shared/dataset-v1.ts';
import { decodeServerInfo, toStatistics } from '../shared/server-info.ts';
import { decodeEnvelope, legacyErrorMessage, type LegacyEnvelope } from './envelope.ts';
import { decodeLegacyTask, toTask } from './task.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
export const LEGACY_ENDPOINTS = {
	/** E2 */ serverInfo: '/info',
	/** E6 */ tasks: '/api/task-list',
	/** E7 */ task: '/api/task/{task_id}',
	/** E18 */ datasets: '/v1/datasets/all',
	/** E19 */ dataset: '/v1/datasets/view/{dataset_id}'
} as const;

export interface LegacyApiOptions {
	readonly baseUrl: string;
	readonly fetch: Fetch;
}

export function createLegacyApiDataSource({ baseUrl, fetch }: LegacyApiOptions): DataSource {
	const http = createHttpClient({ baseUrl, fetch });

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

	const listDatasets = once(async () => {
		const response = await get(LEGACY_ENDPOINTS.datasets);
		assertOk(response, legacyErrorMessage);
		return toDatasetList(response.body, response.label);
	});

	return {
		listTasks,

		async getTask(id) {
			const path = expandPath(LEGACY_ENDPOINTS.task, { task_id: id });
			const { envelope, label } = await getEnvelope(path);
			const context = envelope.context;
			if (context?.has('task')) {
				return toTask(decodeLegacyTask(context.raw('task'), `${context.path}.task`));
			}
			if (envelope.failed) return undefined;
			throw missingPayload(label, 'task', envelope);
		},

		listDatasets,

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
			return toStatistics(info, { tasks: listTasks, datasets: listDatasets });
		}
	};
}

function missingPayload(label: string, key: string, envelope: LegacyEnvelope): DataSourceError {
	const reason = envelope.message ?? `the response has no context.${key}`;
	return new DataSourceError(
		envelope.failed ? 'server' : 'invalid-response',
		`${label}: ${reason}`
	);
}
