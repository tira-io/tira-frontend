import { expect, test } from '#lib/testing/e2e.ts';

test('a suggestion of the header search opens its page', async ({ page }) => {
	await page.goto('/');
	const search = page.getByRole('combobox', { name: 'Search TIRA' });
	await search.fill('archive query log 2023');

	await expect(page.getByRole('option', { name: /^Archive Query Log 2023/ })).toBeVisible();
	await search.press('ArrowDown');
	await search.press('Enter');

	await expect(page).toHaveURL('/tasks/archive-query-log-2023');
	await expect(page.getByRole('listbox', { name: 'Suggestions' })).toBeHidden();
});

test('the search page shows all kinds, and one of them', async ({ page }) => {
	await page.goto('/search?q=software1');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Results for “software1”');
	await expect(page.getByRole('combobox', { name: 'Search TIRA' })).toHaveValue('software1');

	await page.getByRole('link', { name: /^All \d+ systems$/ }).click();

	await expect(page).toHaveURL('/search?q=software1&type=systems');
	const systems = page.getByRole('list', { name: 'Systems' }).getByRole('heading');
	await expect(systems).toHaveCount(25);
	await page.getByRole('button', { name: 'Show more' }).click();
	await expect.poll(() => systems.count()).toBeGreaterThan(25);
});

test('an unknown word finds nothing and says so', async ({ page }) => {
	await page.goto('/search?q=qwertzuiop');
	await expect(page.getByText('Nothing found for “qwertzuiop”.')).toBeVisible();
});

test('phones search on the search page', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/tasks');
	await page.getByRole('link', { name: 'Search', exact: true }).click();

	const search = page.getByRole('combobox', { name: 'Search TIRA' });
	await search.fill('archive');
	await expect(page.getByRole('option').first()).toBeVisible();
	await search.press('Enter');

	await expect(page).toHaveURL('/search?q=archive');
	await expect(page.getByRole('list', { name: 'Tasks' })).toBeVisible();
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	// Less than 0 is the room for the scrollbar.
	expect(overflow).toBeLessThanOrEqual(0);
});
