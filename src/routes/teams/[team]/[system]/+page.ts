import { getDataSource, isStatic, prerenderParams, streamed } from '#lib/data/index.ts';
import type { SystemDetails } from '#lib/data/index.ts';
import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

// With an API, the IDs are unknown at build time: the SPA fallback page serves this route.
export const prerender = isStatic;

// Raw names: SvelteKit encodes the entries itself.
export const entries: EntryGenerator = () =>
	prerenderParams(async (tira) =>
		(await tira.listSystems()).map(({ team, name }) => ({ team, system: name }))
	);

/**
 * A system is shown if it is public, i.e. has at least one positively reviewed and published run:
 * exactly the systems of `listSystems()`. Its details (image, command, …) are extra: only Docker
 * systems have them, and the API lacks them for many of those, so the page works without.
 */
export const load: PageLoad = async ({ fetch, params }) => {
	const tira = await getDataSource(fetch);
	const content = tira.listSystems().then(async (systems) => {
		const system = systems.find(({ team, name }) => team === params.team && name === params.system);
		if (!system) error(404, 'System not found');
		const details: SystemDetails | undefined =
			system.kind === 'docker'
				? await tira.getSystem(system.team, system.name).catch(() => undefined)
				: undefined;
		return { system, details };
	});
	return streamed({ content, breadcrumb: content.then(({ system }) => system.name) });
};
