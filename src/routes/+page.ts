import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

/** How many featured tasks the start page shows. */
const FEATURED = 3;

export const load: PageLoad = async ({ fetch }) => {
	const tira = await getDataSource(fetch);
	const featured = tira
		.listTasks()
		.then((tasks) => tasks.filter((task) => task.featured).slice(0, FEATURED));
	// The number of systems matches the systems page, which lists exactly these.
	const numbers = Promise.all([tira.listSystems(), tira.getStatistics()]).then(
		([systems, statistics]) => ({
			taskCount: statistics.taskCount,
			systemCount: systems.length,
			datasetCount: statistics.datasetCount
		})
	);
	return streamed({ featured, numbers });
};
