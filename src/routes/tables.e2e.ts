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

	await page
		.getByRole('navigation', { name: 'Breadcrumb' })
		.getByRole('link', { name: 'Tasks' })
		.click();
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

test('the task page summarises the numbers and features tasks', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/tasks');

	const stats = page.locator('dl.stats');
	await expect(stats).toContainText('140');
	await expect(stats).toContainText('public systems');
	await expect(stats.getByRole('link', { name: 'datasets' })).toHaveAttribute('href', '/datasets');

	const featured = page.getByRole('region', { name: 'Featured tasks' });
	await expect(featured.getByRole('listitem')).toHaveCount(9);
	await expect(featured.getByRole('listitem').first().locator('.description')).toBeVisible();

	// The whole card is the click target, not only the task name.
	const card = featured.getByRole('listitem').first();
	const name = (await card.getByRole('link').innerText()).trim();
	await card.click({ position: { x: 5, y: 5 } });
	await expect(page).toHaveURL(/\/tasks\/[^/]+$/);
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
});

test('on a phone the task page shows stat cards and compact featured tasks', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/tasks');

	await expect(page.locator('dl.stats .qualifier')).toBeHidden();
	await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeHidden();

	const cards = page.getByRole('region', { name: 'Featured tasks' }).getByRole('listitem');
	await expect(cards.first().locator('.description')).toBeHidden();
	await expect(cards.locator('visible=true')).toHaveCount(4);
	const [first, second] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
	expect(second?.y).toBe(first?.y);

	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect(overflow).toBe(false);
});

for (const width of [1280, 375]) {
	test(`the featured task cards are equally sized at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/tasks');

		const cards = page
			.getByRole('region', { name: 'Featured tasks' })
			.getByRole('listitem')
			.locator('visible=true');
		const boxes = await cards.evaluateAll((items) =>
			items.map((item) => {
				const { width, height } = item.getBoundingClientRect();
				return [Math.round(width), Math.round(height)];
			})
		);

		expect(boxes.length).toBeGreaterThan(1);
		expect(new Set(boxes.map(([w]) => w)).size).toBe(1);
		expect(new Set(boxes.map(([, h]) => h)).size).toBe(1);
	});
}
