import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const tira = await getDataSource(fetch);
	// Only the count of the publications: the page does not list them.
	const content = Promise.all([tira.listEvents(), tira.listPublications()]).then(
		([events, publications]) => ({ events, publicationCount: publications.length })
	);
	return { fluid: true, ...(await streamed({ content })) };
};
