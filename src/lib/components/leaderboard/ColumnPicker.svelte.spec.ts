import { page } from 'vitest/browser';
import { SvelteSet } from 'svelte/reactivity';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ColumnPicker from './ColumnPicker.svelte';

const COLUMNS = [
	{ id: 'ndcg', label: 'nDCG@10' },
	{ id: 'map', label: 'MAP' }
];
const BULK = { show: 'Show all metrics', hide: 'Remove all metrics' };

async function open(hidden: SvelteSet<string>, { bulk = true } = {}) {
	await render(ColumnPicker, {
		columns: COLUMNS,
		hidden,
		label: 'Metrics',
		bulk: bulk ? BULK : undefined
	});
	await page.getByRole('button', { name: 'Metrics' }).click();
	// The list is placed below the button once it opens.
	await expect.element(page.getByRole('checkbox', { name: 'MAP' })).toBeVisible();
}

describe('ColumnPicker.svelte', () => {
	it('hides and shows one item', async () => {
		const hidden = new SvelteSet<string>();
		await open(hidden);

		await page.getByText('MAP', { exact: true }).click();
		await expect.element(page.getByRole('checkbox', { name: 'MAP' })).not.toBeChecked();
		expect([...hidden]).toEqual(['map']);
		await page.getByText('MAP', { exact: true }).click();
		await expect.element(page.getByRole('checkbox', { name: 'MAP' })).toBeChecked();
		expect([...hidden]).toEqual([]);
	});

	it('removes every item at once, and shows them all again', async () => {
		const hidden = new SvelteSet<string>();
		await open(hidden);
		await expect.element(page.getByRole('button', { name: 'Show all metrics' })).toBeDisabled();

		await page.getByRole('button', { name: 'Remove all metrics' }).click();

		expect([...hidden].sort()).toEqual(['map', 'ndcg']);
		await expect.element(page.getByRole('checkbox', { name: 'nDCG@10' })).not.toBeChecked();
		await expect.element(page.getByRole('button', { name: 'Remove all metrics' })).toBeDisabled();

		await page.getByRole('button', { name: 'Show all metrics' }).click();

		expect([...hidden]).toEqual([]);
		await expect.element(page.getByRole('checkbox', { name: 'MAP' })).toBeChecked();
	});

	it('has no bulk buttons unless they are named', async () => {
		await open(new SvelteSet(), { bulk: false });

		await expect.element(page.getByRole('checkbox', { name: 'MAP' })).toBeVisible();
		expect(page.getByRole('button', { name: /all metrics/ }).elements()).toHaveLength(0);
	});
});
