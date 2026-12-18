import { getDataSource, isStatic, prerenderEntries, streamed } from '#lib/data/index.ts';
import { editionsOf } from '#lib/events/events.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

// With an API, the IDs are unknown at build time: the SPA fallback page serves this route.
export const prerender = isStatic;

export const entries: EntryGenerator = () =>
	prerenderEntries(async (tira) => (await tira.listEvents()).map(({ id }) => id));

export const load: PageLoad = async ({ fetch, params }) => {
	const tira = await getDataSource(fetch);
	const found = tira.listEvents().then((events) => {
		const event = events.find(({ id }) => id === params.id) ?? error(404, 'Event not found');
		return { event, editions: editionsOf(event, events) };
	});
	const content = Promise.all([
		found,
		tira.listTasks(),
		tira.listEventPublications(params.id)
	]).then(([{ event, editions }, tasks, papers]) => ({
		event,
		editions,
		tasks: tasks.filter(({ id }) => event.taskIds.includes(id)),
		papers
	}));
	return {
		fluid: true,
		...(await streamed({ content, breadcrumb: found.then(({ event }) => event.name) }))
	};
};
