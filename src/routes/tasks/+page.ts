import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const tira = await getDataSource(fetch);
	const content = Promise.all([tira.listTasks(), tira.getStatistics()]).then(
		([tasks, statistics]) => ({ tasks, statistics })
	);
	return { fluid: true, ...(await streamed({ content })) };
};
