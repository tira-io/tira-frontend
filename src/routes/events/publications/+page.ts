import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const tira = await getDataSource(fetch);
	const content = Promise.all([tira.listPublications(), tira.listEvents()]).then(
		([publications, events]) => ({ publications, events })
	);
	return { fluid: true, ...(await streamed({ content })) };
};
