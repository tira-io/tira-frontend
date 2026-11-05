import { tasks } from '#lib/sample-data/tasks.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => tasks.map(({ id }) => ({ id }));

export const load: PageLoad = ({ params }) => {
	const task = tasks.find((candidate) => candidate.id === params.id);
	if (!task) error(404, 'Task not found');
	return { task, breadcrumb: task.name };
};
