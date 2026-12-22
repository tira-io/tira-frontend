/**
 * A search in progress, for the suggestions and the search page: the results of each kind as they
 * arrive. Results of the previous query stay until the new ones are there, so the page does not
 * flicker while the user types; answers to an outdated query are dropped.
 */
import type {
	SearchAnswer,
	SearchHits,
	SearchKind,
	SearchOptions,
	SearchPage,
	SearchService
} from '#lib/data/search-service.ts';
import { SEARCH_KINDS } from '#lib/data/search-service.ts';
import { wordsOf } from '#lib/text.ts';

export interface ResultGroup<Hit> {
	readonly status: 'loading' | 'ready' | 'failed';
	/** 0 until the first results are there. */
	readonly total: number;
	readonly hits: readonly Hit[];
}

type Groups = { [Kind in SearchKind]: ResultGroup<SearchHits[Kind]> };

const LOADING = { status: 'loading', total: 0, hits: [] } as const;

export class Searcher {
	/** The words of the current query, e.g. to mark them. Empty if there is nothing to search. */
	words: readonly string[] = $state.raw([]);
	groups: Groups = $state.raw({ task: LOADING, system: LOADING, dataset: LOADING });

	readonly loading = $derived(this.#some('loading'));
	readonly total = $derived(SEARCH_KINDS.reduce((sum, kind) => sum + this.groups[kind].total, 0));

	#query = '';
	#limit: number;
	#service: () => Promise<SearchService>;
	/** Counts the queries, to recognise answers to an outdated one. */
	#run = 0;
	/** The query whose results each kind has. */
	#loaded: Partial<Record<SearchKind, number>> = {};

	constructor(service: () => Promise<SearchService>, limit: number) {
		this.#service = service;
		this.#limit = limit;
	}

	/** Loads in advance what the first search needs. */
	prepare(): void {
		this.#service().then(
			(service) => service.prepare(),
			() => {} // Shows when the user searches.
		);
	}

	search(query: string): void {
		this.#run++;
		this.#query = query;
		this.words = wordsOf(query);
		if (this.words.length === 0) {
			this.groups = { task: LOADING, system: LOADING, dataset: LOADING };
			return;
		}
		// One call for all kinds: one request, if the backend searches.
		const answer = this.#ask();
		for (const kind of SEARCH_KINDS) this.#load(kind, answer);
	}

	/** Continues the list of one kind, or repeats what failed. */
	more(kind: SearchKind): void {
		if (this.groups[kind].status === 'loading') return;
		this.#load(kind, this.#ask({ kinds: [kind], offset: this.groups[kind].hits.length }));
	}

	async #ask(options: SearchOptions = {}): Promise<SearchAnswer> {
		const query = this.#query;
		const answer = (await this.#service()).search(query, { limit: this.#limit, ...options });
		// Every kind handles its own failure, but only once its turn comes.
		for (const page of Object.values(answer)) page.catch(() => {});
		// Wrapped by the promise of this function, so the promises inside stay separate.
		return answer;
	}

	async #load<Kind extends SearchKind>(kind: Kind, answer: Promise<SearchAnswer>): Promise<void> {
		const run = this.#run;
		const isFirst = run !== this.#loaded[kind];
		const before: ResultGroup<SearchHits[Kind]> = this.groups[kind];
		this.#set(kind, { ...before, status: 'loading' });
		try {
			const page: SearchPage<SearchHits[Kind]> = await (await answer)[kind];
			if (run !== this.#run) return;
			this.#loaded[kind] = run;
			this.#set(kind, {
				status: 'ready',
				total: page.total,
				hits: isFirst ? page.hits : [...before.hits, ...page.hits]
			});
		} catch (reason) {
			if (run !== this.#run) return;
			console.error(`Searching ${kind}s failed:`, reason);
			// What is there may be of the previous query, which would be wrong here.
			this.#set(kind, { ...(isFirst ? LOADING : before), status: 'failed' });
		}
	}

	#set<Kind extends SearchKind>(kind: Kind, group: ResultGroup<SearchHits[Kind]>): void {
		this.groups = { ...this.groups, [kind]: group };
	}

	#some(status: ResultGroup<unknown>['status']): boolean {
		return SEARCH_KINDS.some((kind) => this.groups[kind].status === status);
	}
}
