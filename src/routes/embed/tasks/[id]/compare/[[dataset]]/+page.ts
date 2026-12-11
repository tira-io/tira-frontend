import { getDataSource, streamed } from '#lib/data/index.ts';
import { loadLeaderboard } from '#lib/leaderboard/load.ts';
import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const prerender = false;

export const load: PageLoad = async ({ fetch, params }) => {
	const tira = await getDataSource(fetch, { anonymous: true });
	const task = tira.getTask(params.id).then((task) => task ?? error(404, 'Task not found'));
	const datasets = tira.listTaskDatasets(params.id);
	const { task: streamedTask, datasets: streamedDatasets } = await streamed({ task, datasets });
	return {
		task: streamedTask,
		datasets: streamedDatasets,
		...(await loadLeaderboard({
			fetch,
			taskId: params.id,
			datasets: streamedDatasets,
			datasetId: params.dataset,
			anonymous: true
		}))
	};
};
