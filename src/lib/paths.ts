import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';

/**
 * Adds a query to a path. A list of values repeats the parameter, e.g. `?filter=a&filter=b`.
 * `anchor` is the ID of the element the link scrolls to.
 */
export function withQuery(
	path: ResolvedPathname,
	query: Record<string, string | readonly string[]>,
	anchor?: string
): ResolvedPathname {
	const search = new URLSearchParams(
		Object.entries(query).flatMap(([key, value]) =>
			typeof value === 'string' ? [[key, value]] : value.map((item) => [key, item])
		)
	).toString();
	const hash = anchor ? `#${anchor}` : '';
	return `${path}${search && `?${search}`}${hash}` as ResolvedPathname;
}

/*
 * Team and system names may contain spaces, `#` or `/`, so they are encoded: `resolve()` inserts
 * parameters as they are. The routes receive them decoded.
 */

export function teamPath(team: string): ResolvedPathname {
	return resolve('/teams/[team]', { team: encodeURIComponent(team) });
}

export function systemPath(system: { team: string; name: string }): ResolvedPathname {
	return resolve('/teams/[team]/[system]', {
		team: encodeURIComponent(system.team),
		system: encodeURIComponent(system.name)
	});
}
