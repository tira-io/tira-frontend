import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Filter } from '../table/types.ts';
import { toFilter } from '../table/filtering.ts';
import PublicationFilters from './PublicationFilters.svelte';

/** Renders the filters like a page that binds them, and returns what it would see. */
async function renderFilters(initial: Filter[] = []) {
	let filters = initial;
	await render(PublicationFilters, {
		series: ['PAN', 'Touché'],
		years: [2023, 2024, 2025],
		get filters() {
			return filters;
		},
		set filters(value) {
			filters = value;
		}
	});
	// Below 1000px, the filters are folded.
	const toggle = page.getByRole('button', { name: 'Show filters' });
	if (toggle.query()) await toggle.click();
	return { ids: () => filters.map(({ id }) => id) };
}

describe('PublicationFilters.svelte', () => {
	it('adds an exact filter for a checked value', async () => {
		const { ids } = await renderFilters();

		await page.getByRole('checkbox', { name: 'Cites a TIRA task' }).click();
		expect(ids()).toEqual(['relation:equals:Cites task']);
	});

	it('checks the values that are filtered, and removes their filter', async () => {
		const { ids } = await renderFilters([toFilter('series', 'equals', 'PAN')]);

		const pan = page.getByRole('checkbox', { name: 'PAN', exact: true });
		await expect.element(pan).toBeChecked();
		await expect.element(page.getByRole('checkbox', { name: 'Touché' })).not.toBeChecked();

		await pan.click();
		expect(ids()).toEqual([]);
	});

	it('filters by a range of years and keeps its ends in order', async () => {
		const { ids } = await renderFilters([toFilter('year', 'range', '2023..2024')]);

		await expect.element(page.getByRole('combobox', { name: 'To year' })).toHaveValue('2024');
		await page.getByRole('combobox', { name: 'From year' }).selectOptions('2025');
		expect(ids()).toEqual(['year:range:2025..2025']);
	});

	it('drops the filter for the full range', async () => {
		const { ids } = await renderFilters([toFilter('year', 'range', '2024..2025')]);

		await page.getByRole('combobox', { name: 'From year' }).selectOptions('2023');
		expect(ids()).toEqual([]);
	});
});
