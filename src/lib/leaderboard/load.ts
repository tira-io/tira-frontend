import {
	getDataSource,
	streamed,
	type Fetch,
	type Leaderboard,
	type Streamed,
	type TaskDataset
} from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import { defaultDatasetId } from './leaderboard.ts';

/** A task view with a leaderboard, once its data has arrived. */
export type LeaderboardContent = {
	datasets: TaskDataset[];
	datasetId: string | undefined;
	leaderboard: Leaderboard | undefined;
};

/** The page data of a task view with a leaderboard: the layout's datasets and `loadLeaderboard()`. */
export type LeaderboardData = { [K in keyof LeaderboardContent]: Streamed<LeaderboardContent[K]> };

/**
 * Loads the leaderboard of a task view: of `datasetId`, or of the task's default dataset. The task's
 * datasets come from the layout. Streamed like all task data (see `streamed()`).
 */
export async function loadLeaderboard(options: {
	fetch: Fetch;
	taskId: string;
	datasets: Streamed<TaskDataset[]>;
	datasetId?: string;
	anonymous?: boolean;
}) {
	const tira = await getDataSource(options.fetch, { anonymous: options.anonymous });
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
