/** Test helpers: a search service that answers from given results. */
import { vi } from 'vitest';
import type { SearchAnswer, SearchHits, SearchService } from '#lib/data/search-service.ts';

export const TASK: SearchHits['task'] = {
	id: 'touche-2024',
	name: 'Touché 2024',
	organizer: { id: 'webis', name: 'Webis' },
	year: '2024',
	excerpt: 'Argument retrieval, also called touche.'
};
export const system = (index: number): SearchHits['system'] => ({
	team: 'webis',
	name: `Touche BM25 ${index}`,
	kind: 'docker',
	taskIds: ['touche-2024']
});
export const DATASET: SearchHits['dataset'] = {
	id: 'touche-2024-test',
	name: 'Touché Test',
	task: { id: 'touche-2024', name: 'Touché 2024' },
	visibility: 'confidential'
};

const of = <Hit>(all: readonly Hit[], limit = 10, offset = 0) =>
	Promise.resolve({ total: all.length, hits: all.slice(offset, offset + limit) });

/** One task, `systems` systems and one dataset for every query except `nothing`. */
export function fakeSearch({ systems = 2 }: { systems?: number } = {}) {
	const allSystems = Array.from({ length: systems }, (_, index) => system(index + 1));
	return {
		prepare: vi.fn(),
		search: vi.fn<SearchService['search']>((query, { limit, offset } = {}): SearchAnswer => {
			if (query === 'nothing') return { task: of([]), system: of([]), dataset: of([]) };
			return {
				task: of([TASK], limit, offset),
				system: of(allSystems, limit, offset),
				dataset: of([DATASET], limit, offset)
			};
		})
	};
}
