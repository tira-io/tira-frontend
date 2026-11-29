import { getDataSource, isStatic, prerenderParams, streamed } from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

// With an API, the IDs are unknown at build time: the SPA fallback page serves this route.
export const prerender = isStatic;

// Raw names: SvelteKit encodes the entries itself.
export const entries: EntryGenerator = () =>
	prerenderParams(async (tira) =>
		[...new Set((await tira.listSystems()).map(({ team }) => team))].map((team) => ({ team }))
	);

/** A team is known by its public systems; one without any is not found. */
export const load: PageLoad = async ({ fetch, params }) => {
	const systems = (await getDataSource(fetch))
		.listSystems()
		.then((all) => all.filter(({ team }) => team === params.team))
		.then((own) => (own.length > 0 ? own : error(404, 'Team not found')));
	return { fluid: true, ...(await streamed({ systems })), breadcrumb: params.team };
};
