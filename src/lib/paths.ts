import type { ResolvedPathname } from '$app/types';

export function withQuery(path: ResolvedPathname, query: Record<string, string>): ResolvedPathname {
	const search = new URLSearchParams(query).toString();
	return (search ? `${path}?${search}` : path) as ResolvedPathname;
}
