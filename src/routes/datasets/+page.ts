import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const datasets = (await getDataSource(fetch)).listDatasets();
	return { fluid: true, ...(await streamed({ datasets })) };
};
