/**
 * The team a Submissions page shows, kept in the URL (`?team=`) so a page can be reloaded and
 * shared within the team. The parameter is only written for users with several teams; a missing or
 * unknown team falls back to the first one.
 */
import type { TeamId } from '#lib/data/model.ts';

export const TEAM_PARAM = 'team';

/** The team of `teamIds` that `url` asks for, or the first one. */
export function teamFromUrl(
	url: { readonly searchParams: Pick<URLSearchParams, 'get'> },
	teamIds: readonly [TeamId, ...TeamId[]]
): TeamId {
	const requested = url.searchParams.get(TEAM_PARAM);
	return requested && teamIds.includes(requested) ? requested : teamIds[0];
}

/**
 * `path` (from `resolve()`) for `team`, with further query parameters. Parameters that are
 * `undefined` are left out.
 */
export function teamHref<P extends string>(
	path: P,
	team: TeamId,
	teamIds: readonly TeamId[],
	query: Readonly<Record<string, string | undefined>> = {}
): P {
	const params = new URLSearchParams();
	if (teamIds.length > 1) params.set(TEAM_PARAM, team);
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined) params.set(key, value);
	}
	const search = params.toString();
	return (search ? `${path}?${search}` : path) as P;
}
