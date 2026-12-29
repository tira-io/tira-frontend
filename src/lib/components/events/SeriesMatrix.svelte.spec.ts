import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TiraEvent } from '#lib/data/index.ts';
import SeriesMatrix from './SeriesMatrix.svelte';

const pan = (year: number, overviewPaperCount: number): TiraEvent => ({
	id: `pan-clef-${year}`,
	name: `PAN @ CLEF ${year}`,
	series: 'PAN',
	venue: 'CLEF',
	year,
	location: { city: 'Jena', country: 'Germany' },
	taskIds: [],
	overviewPaperCount,
	paperCount: overviewPaperCount
});

// `events` is also an option of Svelte's `mount`, so the properties are passed as `props`.
describe('SeriesMatrix.svelte', () => {
	it('links every edition with its number of overview papers', async () => {
		await render(SeriesMatrix, { props: { events: [pan(2024, 1), pan(2026, 2)] } });

		const row = page.getByRole('row', { name: 'PAN at CLEF, 2 editions', exact: false });
		await expect.element(row).toBeVisible();
		// The year without an edition keeps its column.
		expect(
			page
				.getByRole('columnheader')
				.elements()
				.map((th) => th.textContent)
		).toEqual(['Series', '2024', '2025', '2026']);
		expect(row.getByRole('link').elements()).toHaveLength(2);
		await expect
			.element(page.getByRole('link', { name: 'PAN @ CLEF 2026, Jena: 2 overview papers' }))
			.toHaveAttribute('href', '/events/pan-clef-2026');
		await expect
			.element(page.getByRole('link', { name: 'PAN @ CLEF 2024, Jena: 1 overview paper' }))
			.toMatchTextContent('1');
	});

	it('leaves out events without a series', async () => {
		const cikm = { ...pan(2020, 1), id: 'cikm', name: 'CIKM 2020', series: undefined };
		await render(SeriesMatrix, { props: { events: [pan(2026, 2), cikm] } });

		await expect.element(page.getByRole('columnheader', { name: '2026' })).toBeVisible();
		expect(page.getByRole('columnheader', { name: '2020' }).query()).toBeNull();
		expect(page.getByRole('link').elements()).toHaveLength(1);
	});
});
