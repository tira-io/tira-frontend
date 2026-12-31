/**
 * The team a Submissions page shows is part of its path (`/tasks/<task>/submissions/<team>/…`), so
 * a page can be reloaded and shared within the team. The old `?team=` parameter is still read, to
 * redirect old links.
 */
import { resolve } from '$app/paths';
import type { ResolvedPathname, RouteId } from '$app/types';
import type { TaskId, TeamId } from '#lib/data/model.ts';

export const TEAM_PARAM = 'team';

export type TeamRoute = Extract<RouteId, `/tasks/[id]/submissions/[team]${string}`>;

/** The team of `teamIds` that `url` asks for with the old `?team=` parameter, or the first one. */
export function teamFromUrl(
	url: { readonly searchParams: Pick<URLSearchParams, 'get'> },
	teamIds: readonly [TeamId, ...TeamId[]]
): TeamId {
	const requested = url.searchParams.get(TEAM_PARAM);
	return requested && teamIds.includes(requested) ? requested : teamIds[0];
}

/** The path of `route` for `team`, with query parameters. Parameters that are `undefined` are left out. */
export function teamHref(
	route: TeamRoute,
	taskId: TaskId,
	team: TeamId,
	query: Readonly<Record<string, string | undefined>> = {}
): ResolvedPathname {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined) params.set(key, value);
	}
	const search = params.toString();
	const path = resolve(route as '/tasks/[id]/submissions/[team]', { id: taskId, team });
	return (search ? `${path}?${search}` : path) as ResolvedPathname;
}
