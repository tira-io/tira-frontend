import { prerenderEntries } from '#lib/data/index.ts';

/**
 * `entries` of the Admin pages. They have no data of their own: they are shown to organizers only,
 * and load in the browser. With the file source, an empty page per task is prerendered, because no
 * link to it exists at build time (the Admin tab only appears once the viewer is known).
 */
export const adminPageEntries = () =>
	prerenderEntries(async (tira) => (await tira.listTasks()).map(({ id }) => id));
