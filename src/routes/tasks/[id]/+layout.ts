import { resolve } from '$app/paths';
import { getDataSource, streamed } from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ fetch, params }) => {
	const tira = await getDataSource(fetch);
	const task = tira.getTask(params.id).then((task) => task ?? error(404, 'Task not found'));
	return {
		fluid: true,
		breadcrumbPath: resolve('/tasks/[id]', { id: params.id }),
		...(await streamed({
			task,
			datasets: tira.listTaskDatasets(params.id),
			breadcrumb: task.then(({ name }) => name)
		}))
	};
};
