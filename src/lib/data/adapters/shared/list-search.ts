/**
 * `SearchService` for sources whose backend cannot search: it loads the lists of tasks, systems and
 * datasets once and searches them in the browser. The live lists are about 120 kB compressed; every
 * search after that is instant.
 */
import { excerptAround, wordsOf } from '#lib/text.ts';
import type { DataSource } from '../../data-source.ts';
import { once } from '../../internal/once.ts';
import { indexItems, rank, type IndexedItem } from '../../internal/ranking.ts';
import type { Dataset, RichText, System, Task } from '../../model.ts';
import {
	DEFAULT_SEARCH_LIMIT,
	MAX_QUERY_LENGTH,
	SEARCH_KINDS,
	type SearchKind,
	type SearchPage,
	type SearchService
} from '../../search-service.ts';

/** The lists of a page that stays open are loaded again after this time. */
const MAX_AGE_MS = 10 * 60_000;

type Lists = Pick<DataSource, 'listTasks' | 'listSystems' | 'listDatasets'>;

/** @param createLists A new data source, whose lists are loaded when they are needed first. */
export function createListSearchService(createLists: () => Lists): SearchService {
	let indexes: ReturnType<typeof createIndexes> | undefined;
	let createdAt = 0;

	function current() {
		if (!indexes || Date.now() - createdAt > MAX_AGE_MS) {
			indexes = createIndexes(createLists());
			createdAt = Date.now();
		}
		return indexes;
	}

	return {
		search(query, { kinds = SEARCH_KINDS, limit = DEFAULT_SEARCH_LIMIT, offset = 0 } = {}) {
			const text = query.slice(0, MAX_QUERY_LENGTH);
			const words = wordsOf(text);

			async function find<T, Hit>(
				kind: SearchKind,
				load: () => Promise<IndexedItem<T>[]>,
				toHit: (item: T) => Hit
			): Promise<SearchPage<Hit>> {
				if (words.length === 0 || !kinds.includes(kind)) return { total: 0, hits: [] };
				const found = rank(await load(), text);
				return { total: found.length, hits: found.slice(offset, offset + limit).map(toHit) };
			}

			const { tasks, systems, datasets } = current();
			return {
				task: find('task', tasks, ({ id, name, organizer, year, description }) => ({
					id,
					name,
					organizer,
					year,
					excerpt: excerptAround(description, words)
				})),
				system: find('system', systems, (system) => system),
				dataset: find('dataset', datasets, ({ id, name, task, visibility, description }) => ({
					id,
					name,
					task,
					visibility,
					excerpt: excerptAround(plainText(description), words)
				}))
			};
		},

		prepare() {
			// A failure shows when the user searches, which tries again.
			for (const load of Object.values(current())) load().catch(() => {});
		}
	};
}

function createIndexes(lists: Lists) {
	return {
		tasks: once(async () => indexItems(newestFirst(await lists.listTasks()), describeTask)),
		systems: once(async () => indexItems(await lists.listSystems(), describeSystem)),
		datasets: once(async () => indexItems(await lists.listDatasets(), describeDataset))
	};
}

/** Many tasks have an edition per year: of those that match equally well, the latest comes first. */
function newestFirst(tasks: readonly Task[]): Task[] {
	return tasks.toSorted((a, b) => (b.year ?? '').localeCompare(a.year ?? ''));
}

const describeTask = (task: Task) => ({
	title: task.name,
	fields: [
		{ text: task.name, weight: 10 },
		{ text: task.id, weight: 8 },
		{ text: task.year ?? '', weight: 6 },
		{ text: task.organizer?.name ?? '', weight: 5 },
		{ text: task.description, weight: 1 }
	]
});

const describeSystem = (system: System) => ({
	title: system.name,
	fields: [
		{ text: system.name, weight: 10 },
		{ text: system.team, weight: 8 },
		{ text: system.taskIds.join(' '), weight: 2 }
	]
});

const describeDataset = (dataset: Dataset) => ({
	title: dataset.name,
	fields: [
		{ text: dataset.name, weight: 10 },
		{ text: dataset.id, weight: 8 },
		{ text: dataset.irDatasetsIds.join(' '), weight: 6 },
		{ text: dataset.task.name, weight: 4 },
		{ text: plainText(dataset.description), weight: 1 }
	]
});

function plainText(text: RichText | undefined): string {
	return (text ?? []).map((spans) => spans.map((span) => span.text).join('')).join(' ');
}
