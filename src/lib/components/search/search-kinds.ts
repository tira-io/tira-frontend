/** How the kinds of search results are called and where a result leads. */
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { SearchHits, SearchKind } from '#lib/data/search-service.ts';
import { systemPath, withQuery } from '#lib/paths.ts';
import { assignment, database, memory } from '../icons/icons.ts';

export const SEARCH_KIND_INFO: Record<
	SearchKind,
	{ readonly label: string; readonly icon: string; /** Value of `?type=`. */ readonly type: string }
> = {
	task: { label: 'Tasks', icon: assignment, type: 'tasks' },
	system: { label: 'Systems', icon: memory, type: 'systems' },
	dataset: { label: 'Datasets', icon: database, type: 'datasets' }
};

/** A result as text: what it is called, what it belongs to, and its page. */
export interface ResultText {
	readonly key: string;
	readonly title: string;
	readonly detail: string;
	readonly href: ResolvedPathname;
}

export const RESULT_TEXT: { [Kind in SearchKind]: (hit: SearchHits[Kind]) => ResultText } = {
	task: (task) => ({
		key: task.id,
		title: task.name,
		detail: [task.organizer?.name, task.year].filter(Boolean).join(' · '),
		href: resolve('/tasks/[id]', { id: task.id })
	}),
	system: (system) => ({
		key: JSON.stringify([system.team, system.name]),
		title: system.name,
		detail: system.team,
		href: systemPath(system)
	}),
	dataset: (dataset) => ({
		key: dataset.id,
		title: dataset.name,
		detail: dataset.task.name,
		href: resolve('/datasets/[id]', { id: dataset.id })
	})
};

/** The search page, for all kinds or one. */
export function searchPath(query: string, kind?: SearchKind): ResolvedPathname {
	return withQuery(resolve('/search'), {
		q: query,
		...(kind ? { type: SEARCH_KIND_INFO[kind].type } : {})
	});
}
