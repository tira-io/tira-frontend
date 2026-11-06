import { getDataSource, prerenderEntries } from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () =>
	prerenderEntries(async (tira) => (await tira.listDatasets()).map(({ id }) => id));

export const load: PageLoad = async ({ fetch, params }) => {
	const dataset = await (await getDataSource(fetch)).getDataset(params.id);
	if (!dataset) error(404, 'Dataset not found');
	return { dataset, breadcrumb: dataset.name };
};
