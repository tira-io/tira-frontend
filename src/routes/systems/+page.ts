import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const systems = (await getDataSource(fetch)).listSystems();
	return { fluid: true, ...(await streamed({ systems })) };
};
