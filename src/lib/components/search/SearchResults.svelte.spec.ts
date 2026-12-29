import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { SearchKind } from '#lib/data/search-service.ts';
import { fakeSearch } from './testing.ts';
import SearchResults from './SearchResults.svelte';

vi.mock('$app/paths', () => ({
	resolve: (path: string, params: Record<string, string> = {}) =>
		path.replace(/\[(\w+)\]/g, (_, name: string) => params[name])
}));

const show = (service = fakeSearch(), props: { query?: string; kind?: SearchKind } = {}) =>
	render(SearchResults, { query: 'touche', service: async () => service, ...props });
const items = (name: string) => page.getByRole('list', { name }).getByRole('heading').elements();

describe('SearchResults.svelte', () => {
	it('shows the best results of every kind and how many there are', async () => {
		const service = fakeSearch({ systems: 30 });
		await show(service);

		await expect.element(page.getByRole('link', { name: 'Tasks 1' })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Systems 30', exact: true }))
			.toHaveAttribute('href', '/search?q=touche&type=systems');
		expect(items('Systems')).toHaveLength(5);
		await expect
			.element(page.getByRole('link', { name: 'All 30 systems' }))
			.toHaveAttribute('href', '/search?q=touche&type=systems');
		await expect.element(page.getByText('Argument retrieval, also called touche.')).toBeVisible();
		expect(service.search).toHaveBeenCalledTimes(1);
	});

	it('goes through the results of one kind', async () => {
		const service = fakeSearch({ systems: 30 });
		await show(service, { kind: 'system' });
		await expect.element(page.getByRole('heading', { name: 'Systems' })).toBeVisible();
		await expect.element(page.getByRole('heading', { name: 'Tasks' })).not.toBeInTheDocument();
		expect(items('Systems')).toHaveLength(25);

		await userEvent.click(page.getByRole('button', { name: 'Show more' }));

		await expect.poll(() => items('Systems').length).toBe(30);
		expect(service.search).toHaveBeenLastCalledWith('touche', {
			kinds: ['system'],
			limit: 25,
			offset: 25
		});
		await expect.element(page.getByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
	});

	it('searches again when the query changes, not when only the kind does', async () => {
		const service = fakeSearch();
		const { rerender } = await show(service);
		await rerender({ kind: 'task' });
		await expect.element(page.getByRole('heading', { name: 'Systems' })).not.toBeInTheDocument();
		expect(service.search).toHaveBeenCalledTimes(1);

		await rerender({ query: 'nothing', kind: undefined });
		await expect
			.element(page.getByText('Nothing found for “nothing”', { exact: false }))
			.toBeVisible();
	});

	it('keeps the other kinds if one fails, and tries that one again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const service = fakeSearch();
		const answer = service.search('x');
		// Fails only when asked: a promise rejected earlier would count as unhandled.
		service.search.mockImplementationOnce(() => ({
			...answer,
			dataset: Promise.reject(new Error('down'))
		}));
		await show(service);

		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent('Datasets could not be searched');
		expect(items('Tasks')).toHaveLength(1);
		await expect.element(page.getByRole('link', { name: 'Datasets', exact: true })).toBeVisible();
		await userEvent.click(page.getByRole('button', { name: 'Try again' }));

		await expect.poll(() => items('Datasets').length).toBe(1);
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});
});
