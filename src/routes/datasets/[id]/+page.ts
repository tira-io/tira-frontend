import { getDataSource, isStatic, prerenderEntries, streamed } from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

// With an API, the IDs are unknown at build time: the SPA fallback page serves this route.
export const prerender = isStatic;

export const entries: EntryGenerator = () =>
	prerenderEntries(async (tira) => (await tira.listDatasets()).map(({ id }) => id));

export const load: PageLoad = async ({ fetch, params }) => {
	const dataset = (await getDataSource(fetch))
		.getDataset(params.id)
		.then((dataset) => dataset ?? error(404, 'Dataset not found'));
	return streamed({ dataset, breadcrumb: dataset.then(({ name }) => name) });
};
