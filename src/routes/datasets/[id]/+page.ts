import { datasets } from '#lib/sample-data/datasets.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => datasets.map(({ id }) => ({ id }));

export const load: PageLoad = ({ params }) => {
	const dataset = datasets.find((candidate) => candidate.id === params.id);
	if (!dataset) error(404, 'Dataset not found');
	return { dataset, breadcrumb: dataset.name };
};
