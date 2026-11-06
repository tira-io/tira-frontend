import { getDataSource } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const tira = await getDataSource(fetch);
	const [tasks, statistics] = await Promise.all([tira.listTasks(), tira.getStatistics()]);
	return { tasks, statistics, fluid: true };
};
