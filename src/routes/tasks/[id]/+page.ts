import { prerenderEntries } from '#lib/data/index.ts';
import { loadLeaderboard } from '#lib/leaderboard/load.ts';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () =>
	prerenderEntries(async (tira) => (await tira.listTasks()).map(({ id }) => id));

export const load: PageLoad = async ({ fetch, params, parent }) =>
	loadLeaderboard({ fetch, taskId: params.id, datasets: (await parent()).datasets });
