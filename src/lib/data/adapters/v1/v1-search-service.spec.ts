import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { SearchService } from '../../search-service.ts';
import { createV1SearchService } from './v1-search-service.ts';

const RESULTS = {
	results: {
		tasks: {
			total: 12,
			items: [
				{ id: 't', name: 'Touché', organizer: { id: 'webis', name: 'Webis' }, year: '2024' },
				{ name: 'without an ID' }
			]
		},
		systems: {
			total: 1,
			items: [{ team: 'webis', name: 'BM25', kind: 'docker', taskIds: ['t'] }]
		},
		datasets: {
			total: 1,
			items: [
				{
					id: 'd',
					name: 'Test',
					task: { id: 't', name: 'Touché' },
					visibility: 'confidential',
					excerpt: 'a match'
				}
			]
		}
	}
};

const local = { total: 7, hits: [] };
const fallback = () => ({
	search: vi.fn<SearchService['search']>(() => ({
		task: Promise.resolve(local),
		system: Promise.resolve(local),
		dataset: Promise.resolve(local)
	})),
	prepare: vi.fn()
});
const service = (fetch: Fetch, other = fallback()) =>
	createV1SearchService({ baseUrl: TEST_BASE_URL, fetch, fallback: other });

describe('v1 search service (proposed endpoint)', () => {
	it('asks once for all kinds', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetch = fakeFetch(() => json(RESULTS));
		const answer = service(fetch).search(' touché ', { limit: 5, offset: 10 });

		expect(await answer.task).toEqual({
			total: 12,
			hits: [{ id: 't', name: 'Touché', organizer: { id: 'webis', name: 'Webis' }, year: '2024' }]
		});
		expect((await answer.system).hits).toEqual(RESULTS.results.systems.items);
		expect((await answer.dataset).hits).toEqual(RESULTS.results.datasets.items);
		expect(fetch.paths()).toEqual(['/v1/search?q=touché&limit=5&offset=10']);
	});

	it('asks only for the kinds that are needed', async () => {
		const fetch = fakeFetch(() => json({ results: { systems: RESULTS.results.systems } }));
		const answer = service(fetch).search('x', { kinds: ['system'], limit: 5, offset: 5 });

		expect((await answer.system).total).toBe(1);
		expect(await answer.task).toEqual({ total: 0, hits: [] });
		expect(fetch.paths()).toEqual(['/v1/search?q=x&types=system&limit=5&offset=5']);
	});

	it('sends no request without a word', async () => {
		const fetch = fakeFetch(() => json(RESULTS));
		expect(await service(fetch).search(' - ').task).toEqual({ total: 0, hits: [] });
		expect(fetch.requests).toEqual([]);
	});

	it('searches in the lists while the backend has no search, and stops asking for it', async () => {
		const fetch = fakeFetch(() => json({ title: 'Not Found' }, 404));
		const other = fallback();
		const search = service(fetch, other);

		const answer = search.search('x');
		expect(await answer.task).toBe(local);
		expect(await answer.dataset).toBe(local);
		expect(other.search).toHaveBeenCalledTimes(1);
		await search.search('y').system;
		search.prepare();

		expect(fetch.requests).toHaveLength(1);
		expect(other.prepare).toHaveBeenCalledOnce();
	});

	it('also understands the 404 page that the live server sends today', async () => {
		const notFound = () =>
			new Response('<!DOCTYPE html><title>Not Found</title>', {
				status: 404,
				headers: { 'Content-Type': 'text/html; charset=utf-8' }
			});
		expect(await service(fakeFetch(notFound)).search('x').task).toBe(local);
	});

	it('reports a failure of the backend', async () => {
		const answer = service(fakeFetch(() => json({ detail: 'broken' }, 500))).search('x');
		await Promise.all(
			[answer.task, answer.system, answer.dataset].map((page) =>
				expect(page).rejects.toMatchObject({ kind: 'server' })
			)
		);
	});
});
