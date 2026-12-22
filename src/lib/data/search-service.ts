/**
 * The search over tasks, systems and datasets, behind the search field of the header and the page
 * `/search`. Implemented once per backend, selected with `getSearchService()`.
 */
import type { Dataset, System, Task } from './model.ts';

/** What can be found, in the order the results are shown. */
export const SEARCH_KINDS = ['task', 'system', 'dataset'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

interface Excerpt {
	/** Plain text around the match, if it is in the description; shows why the item was found. */
	readonly excerpt?: string;
}

/** The part of each item that a result shows. */
export interface SearchHits {
	readonly task: Pick<Task, 'id' | 'name' | 'organizer' | 'year'> & Excerpt;
	readonly system: System;
	readonly dataset: Pick<Dataset, 'id' | 'name' | 'task' | 'visibility'> & Excerpt;
}

/** Some of the results of one kind, best first. */
export interface SearchPage<Hit> {
	/** How many there are in total. */
	readonly total: number;
	readonly hits: readonly Hit[];
}

/**
 * The results of every kind. Separate promises, because a backend without a search of its own
 * delivers them one after the other (datasets take seconds), and one may fail without the others.
 */
export type SearchAnswer = {
	readonly [Kind in SearchKind]: Promise<SearchPage<SearchHits[Kind]>>;
};

export interface SearchOptions {
	/** The kinds to search, e.g. to continue one list; the others come back empty. Default: all. */
	readonly kinds?: readonly SearchKind[];
	/** Results per kind. Default: 10. */
	readonly limit?: number;
	/** Results to skip per kind, to continue a list. Default: 0. */
	readonly offset?: number;
}

export interface SearchService {
	/**
	 * Finds the items that contain every word of `query`, in any of their fields and in any order.
	 * Case, accents and punctuation do not matter. Without a word in `query`, nothing is found.
	 * The promises reject with a `DataSourceError`.
	 */
	search(query: string, options?: SearchOptions): SearchAnswer;

	/** The user is about to search: loads what takes time. Never fails. */
	prepare(): void;
}

export const DEFAULT_SEARCH_LIMIT = 10;
/** Longer queries are cut off: nobody types them, and a URL can say anything. */
export const MAX_QUERY_LENGTH = 200;
