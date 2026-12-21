import { prerenderEntries } from '#lib/data/index.ts';

/**
 * `entries` of the Submissions pages. Like the Admin pages, they have no data of their own: they
 * show a team's data to its members only, and load it in the browser. With the file source, an
 * empty page per task is prerendered, because no link to it exists at build time.
 */
export const teamPageEntries = () =>
	prerenderEntries(async (tira) => (await tira.listTasks()).map(({ id }) => id));
