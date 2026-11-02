import { expect, test } from '@playwright/test';

test('the task table shows 100 compact rows per page and uses the full width', async ({ page }) => {
	await page.setViewportSize({ width: 1600, height: 900 });
	await page.goto('/tasks');

	await expect(page.locator('tbody tr')).toHaveCount(100);
	await expect(page.getByText('1–100 of 140')).toBeVisible();

	const row = await page.locator('tbody tr').first().boundingBox();
	expect(row?.height).toBeLessThanOrEqual(30);

	const table = await page.locator('table').boundingBox();
	expect(table?.width).toBeGreaterThan(1500);
});

test('the task table can be filtered per column from the search bar', async ({ page }) => {
	await page.goto('/tasks');
	const search = page.getByRole('combobox', { name: 'Filter Tasks' });

	await search.fill('host:');
	await search.press('ArrowDown');
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Host: PAN');

	await search.fill('submissions:>500');
	await search.press('Enter');
	await search.fill('diarization');
	await search.press('Enter');

	const pills = page.getByRole('list', { name: 'Active filters' });
	await expect(pills).toContainText('Submissions: > 500');
	await expect(pills).toContainText('diarization');
	await expect(page.getByRole('status').filter({ hasText: 'rows' })).toContainText('of 140 rows');

	for (const cell of await page.locator('tbody td:last-child').allInnerTexts()) {
		expect(cell.trim()).toBe('PAN');
	}
});

test('the dataset table is searchable and sortable', async ({ page }) => {
	await page.goto('/datasets');

	await page.getByRole('button', { name: 'TIRA ID' }).click();
	await expect(page.getByRole('columnheader', { name: 'TIRA ID' })).toHaveAttribute(
		'aria-sort',
		'ascending'
	);

	const search = page.getByRole('combobox', { name: 'Filter Datasets' });
	await search.fill('type:private');
	await search.press('Enter');
	await expect(page.getByRole('list', { name: 'Active filters' })).toContainText(
		'Type: Private Test'
	);
});

test('a task links to its detail page and back', async ({ page }) => {
	await page.goto('/tasks');

	const first = page.locator('tbody tr').first().getByRole('link');
	const name = (await first.innerText()).trim();
	await first.click();

	await expect(page).toHaveURL(/\/tasks\/[^/]+$/);
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tasks' })
	).toHaveAttribute('aria-current', 'page');

	await page.getByRole('link', { name: '← All tasks' }).click();
	await expect(page).toHaveURL('/tasks');
});

test('a dataset links to its task', async ({ page }) => {
	await page.goto('/datasets');

	const row = page.locator('tbody tr').first();
	const task = (await row.getByRole('link').nth(1).innerText()).trim();
	await row.getByRole('link').nth(1).click();

	await expect(page).toHaveURL(/\/tasks\/[^/]+$/);
	await expect(page.getByRole('heading', { level: 1, name: task })).toBeVisible();
});

test('an unknown id shows a 404', async ({ page }) => {
	const response = await page.goto('/tasks/does-not-exist');

	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
});

test('the New task button runs its action', async ({ page }) => {
	await page.goto('/tasks');

	await page.getByRole('button', { name: 'New task' }).click();

	await expect(page.getByRole('status').filter({ hasText: 'not implemented' })).toBeVisible();
});
