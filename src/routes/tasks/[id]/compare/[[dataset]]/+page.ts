import { loadLeaderboard } from '#lib/leaderboard/load.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, params, parent }) =>
	loadLeaderboard({
		fetch,
		taskId: params.id,
		datasets: (await parent()).datasets,
		datasetId: params.dataset
	});
