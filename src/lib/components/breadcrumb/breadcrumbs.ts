import type { ResolvedPathname } from '$app/types';

export type Crumb = {
	label: string;
	href: ResolvedPathname;
	/** The label is still loading; show a placeholder. */
	loading?: boolean;
};

const SECTION_LABELS: Record<string, string> = {
	tasks: 'Tasks',
	datasets: 'Datasets',
	events: 'Events',
	publications: 'Publications',
	systems: 'Systems',
	teams: 'Teams',
	search: 'Search',
	claim: 'Claim an upload',
	submissions: 'Submissions'
};

type Options = {
	pathname: string;
	home: ResolvedPathname;
	title?: string;
	/** The title of the current page is still loading. */
	titleLoading?: boolean;
	error?: string;
};

function label(segment: string) {
	if (segment in SECTION_LABELS) return SECTION_LABELS[segment];
	try {
		return decodeURIComponent(segment);
	} catch {
		return segment;
	}
}

export function buildBreadcrumbs({
	pathname,
	home,
	title,
	titleLoading = false,
	error
}: Options): Crumb[] {
	const prefix = home.replace(/\/$/, '');
	const rest = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : pathname;
	const segments = rest.split('/').filter(Boolean);
	const crumbs: Crumb[] = [{ label: 'TIRA', href: home }];

	if (error !== undefined) {
		crumbs.push({ label: error, href: pathname as ResolvedPathname });
		return crumbs;
	}

	segments.forEach((segment, index) => {
		const isCurrent = index === segments.length - 1;
		crumbs.push({
			label: isCurrent && title ? title : label(segment),
			href: `${prefix}/${segments.slice(0, index + 1).join('/')}` as ResolvedPathname,
			...(isCurrent && titleLoading ? { loading: true } : {})
		});
	});
	return crumbs;
}
