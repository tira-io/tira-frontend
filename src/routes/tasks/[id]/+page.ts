import { getDataSource, prerenderEntries, streamed } from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () =>
	prerenderEntries(async (tira) => (await tira.listTasks()).map(({ id }) => id));

export const load: PageLoad = async ({ fetch, params }) => {
	const task = (await getDataSource(fetch))
		.getTask(params.id)
		.then((task) => task ?? error(404, 'Task not found'));
	return streamed({ task, breadcrumb: task.then(({ name }) => name) });
};
