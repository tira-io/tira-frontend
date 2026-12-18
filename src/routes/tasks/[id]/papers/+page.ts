import { getDataSource, streamed } from '#lib/data/index.ts';
import { eventOfTask } from '#lib/events/events.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, params }) => {
	const tira = await getDataSource(fetch);
	const content = tira.listEvents().then(async (events) => {
		const event = eventOfTask(events, params.id);
		return event && { event, papers: await tira.listEventPublications(event.id) };
	});
	return streamed({ content });
};
