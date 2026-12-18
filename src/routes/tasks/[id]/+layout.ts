import { resolve } from '$app/paths';
import { getDataSource, isStatic, streamed } from '#lib/data/index.ts';
import { eventOfTask } from '#lib/events/events.ts';
import { error } from '@sveltejs/kit';
import type { LayoutLoad } from './$types';

// With an API, the IDs are unknown at build time: the SPA fallback page serves this route.
export const prerender = isStatic;

export const load: LayoutLoad = async ({ fetch, params }) => {
	const tira = await getDataSource(fetch);
	const task = tira.getTask(params.id).then((task) => task ?? error(404, 'Task not found'));
	return {
		fluid: true,
		breadcrumbPath: resolve('/tasks/[id]', { id: params.id }),
		...(await streamed({
			task,
			datasets: tira.listTaskDatasets(params.id),
			// Only an extra of the header and the tabs: without it, the task's page still works.
			event: tira.listEvents().then(
				(events) => eventOfTask(events, params.id),
				() => undefined
			),
			breadcrumb: task.then(({ name }) => name)
		}))
	};
};
