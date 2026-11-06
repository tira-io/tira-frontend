/**
 * `ServerInfo` (`GET /info`, E2). Both APIs serve it. The legacy API fills the counts; the v1 target
 * specification only promises `version` and `restApiVersion`, so every count is optional.
 */
import type { PlatformStatistics } from '../../model.ts';
import { JsonObject } from '../../internal/json.ts';

export interface ServerInfoDto {
	readonly version?: string;
	readonly restApiVersion?: string;
	readonly publicSystemCount?: number;
	readonly datasetCount?: number;
	readonly taskCount?: number;
}

export function decodeServerInfo(value: unknown, path: string): ServerInfoDto {
	const json = JsonObject.from(value, path);
	return {
		version: json.optionalString('version'),
		restApiVersion: json.optionalString('restApiVersion'),
		publicSystemCount: json.optionalCount('publicSystemCount'),
		datasetCount: json.optionalCount('datasetCount'),
		taskCount: json.optionalCount('taskCount')
	};
}

/**
 * Takes the counts from `/info` and counts the lists for the ones it lacks, so the statistics are
 * complete as long as the lists can be loaded.
 */
export async function toStatistics(
	info: ServerInfoDto,
	lists: { tasks: () => Promise<readonly unknown[]>; datasets: () => Promise<readonly unknown[]> }
): Promise<PlatformStatistics> {
	const [taskCount, datasetCount] = await Promise.all([
		info.taskCount ?? lists.tasks().then((tasks) => tasks.length),
		info.datasetCount ?? lists.datasets().then((datasets) => datasets.length)
	]);
	return { taskCount, datasetCount, publicSystemCount: info.publicSystemCount };
}
