import { getDataSource, streamed } from '#lib/data/index.ts';
import type { PageLoad } from './$types';
import { groupByTeam } from './teams.ts';

export const load: PageLoad = async ({ fetch }) => {
	const teams = (await getDataSource(fetch)).listSystems().then(groupByTeam);
	return { fluid: true, ...(await streamed({ teams })) };
};
