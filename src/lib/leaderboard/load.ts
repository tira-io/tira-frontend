import { getDataSource, streamed, type Leaderboard, type TaskDataset } from '#lib/data/index.ts';
import type { Fetch } from '#lib/data/internal/http.ts';
import { error } from '@sveltejs/kit';
import { defaultDatasetId } from './leaderboard.ts';

/**
 * Loads the leaderboard of a task view: of `datasetId`, or of the task's default dataset. The task's
 * datasets come from the layout. Streamed like all task data (see `streamed()`).
 */
export async function loadLeaderboard(options: {
	fetch: Fetch;
	taskId: string;
	datasets: TaskDataset[] | Promise<TaskDataset[]>;
	datasetId?: string;
}) {
	const tira = await getDataSource(options.fetch);
	const datasetId = Promise.resolve(options.datasets).then((datasets) => {
		if (!options.datasetId) return defaultDatasetId(datasets);
		if (!datasets.some((dataset) => dataset.id === options.datasetId)) {
			error(404, 'Dataset not found in this task');
		}
		return options.datasetId;
	});
	const leaderboard = datasetId.then((id): Promise<Leaderboard | undefined> | undefined =>
		id ? tira.getLeaderboard(options.taskId, id) : undefined
	);
	return streamed({ datasetId, leaderboard });
}
