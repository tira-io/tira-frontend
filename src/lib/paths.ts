import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';

export function withQuery(path: ResolvedPathname, query: Record<string, string>): ResolvedPathname {
	const search = new URLSearchParams(query).toString();
	return (search ? `${path}?${search}` : path) as ResolvedPathname;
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
