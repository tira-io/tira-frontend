import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Dataset, System, Task } from '../../model.ts';
import { createListSearchService } from './list-search.ts';

const task = (id: string, name: string, rest: Partial<Task> = {}): Task => ({
	id,
	name,
	description: '',
	type: 'standard',
	featured: false,
	...rest
});
const tasks = [
	task('touche-2023', 'Touché Image Search 2023', { year: '2023' }),
	task('touche-2024', 'Touché Image Search 2024', { year: '2024' }),
	task('clickbait', 'Clickbait Detection', {
		description: 'Find clickbait in the image of a post.',
		organizer: { id: 'webis', name: 'Webis' }
	}),
	task('imagery', 'Imagery')
];
const systems: System[] = [
	{ team: 'ir-starter', name: 'BM25', kind: 'docker', taskIds: ['touche-2024'] },
	{ team: 'bm25-fans', name: 'dense', kind: 'upload', taskIds: ['clickbait'] }
];
const datasets: Dataset[] = [
	{
		id: 'cw12-test',
		name: 'ClueWeb12',
		task: { id: 'touche-2024', name: 'Touché Image Search 2024' },
		visibility: 'confidential',
		description: [[{ text: 'Web pages, see ' }, { text: 'the paper', href: 'https://a.test/' }]],
		irDatasetsIds: ['clueweb12/b13'],
		downloads: []
	}
];
function lists() {
	return {
		listTasks: vi.fn(async () => tasks),
		listSystems: vi.fn(async () => systems),
		listDatasets: vi.fn(async () => datasets)
	};
}

const ids = async (query: string) => {
	const answer = createListSearchService(lists).search(query);
	return {
		tasks: (await answer.task).hits.map(({ id }) => id),
		systems: (await answer.system).hits.map(({ name }) => name),
		datasets: (await answer.dataset).hits.map(({ id }) => id)
	};
};

afterEach(() => vi.useRealTimers());

describe('list search', () => {
	it('finds every word in any field, regardless of accents, order and punctuation', async () => {
		expect((await ids('image-search TOUCHE 2023')).tasks).toEqual(['touche-2023']);
		expect((await ids('webis clickbait')).tasks).toEqual(['clickbait']);
		expect((await ids('touche clickbait')).tasks).toEqual([]);
		expect((await ids('b13')).datasets).toEqual(['cw12-test']);
	});

	it('ranks names above other fields, and the latest edition first', async () => {
		expect((await ids('image')).tasks).toEqual([
			'touche-2024',
			'touche-2023',
			'imagery',
			'clickbait'
		]);
		expect((await ids('imagery')).tasks).toEqual(['imagery']);
		expect((await ids('bm25')).systems).toEqual(['BM25', 'dense']);
	});

	it('shows the description only where it matches', async () => {
		const answer = createListSearchService(lists).search('paper');
		expect((await answer.dataset).hits[0]).toEqual({
			id: 'cw12-test',
			name: 'ClueWeb12',
			task: { id: 'touche-2024', name: 'Touché Image Search 2024' },
			visibility: 'confidential',
			excerpt: 'Web pages, see the paper'
		});
		const byName = createListSearchService(lists).search('clueweb12');
		expect((await byName.dataset).hits[0].excerpt).toBeUndefined();
	});

	it('returns the asked part and the total', async () => {
		const { task: page } = createListSearchService(lists).search('image', { limit: 2, offset: 1 });
		const { total, hits } = await page;
		expect(total).toBe(4);
		expect(hits.map(({ id }) => id)).toEqual(['touche-2023', 'imagery']);
	});

	it('finds nothing without a word, and loads nothing for it', async () => {
		const source = lists();
		const { task: page } = createListSearchService(() => source).search(' - ');
		expect(await page).toEqual({ total: 0, hits: [] });
		expect(source.listTasks).not.toHaveBeenCalled();
	});

	it('loads the lists once, and again when they are old', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const source = lists();
		const service = createListSearchService(() => source);
		service.prepare();
		await service.search('image').task;
		await service.search('bm25').task;
		expect(source.listTasks).toHaveBeenCalledTimes(1);

		vi.setSystemTime(Date.now() + 11 * 60_000);
		await service.search('image').task;
		expect(source.listTasks).toHaveBeenCalledTimes(2);
	});

	it('answers for the other kinds if one list fails, and tries that one again', async () => {
		const source = lists();
		source.listDatasets.mockRejectedValueOnce(new Error('down'));
		const service = createListSearchService(() => source);

		const answer = service.search('touche');
		await expect(answer.dataset).rejects.toThrow('down');
		expect((await answer.task).total).toBe(2);
		expect((await service.search('touche').dataset).total).toBe(1);
	});
});
