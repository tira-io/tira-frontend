import { getDataSource } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const datasets = await (await getDataSource(fetch)).listDatasets();
	return { datasets, fluid: true };
};
