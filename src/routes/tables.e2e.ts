import { expect, test } from '#lib/testing/e2e.ts';

test('the task table shows all rows compactly and stops growing at 80rem', async ({ page }) => {
	await page.setViewportSize({ width: 1600, height: 900 });
	await page.goto('/tasks');

	await expect(page.locator('tbody tr')).toHaveCount(140);

	const row = await page.locator('tbody tr').first().boundingBox();
	expect(row?.height).toBeLessThanOrEqual(30);

	const table = await page.locator('table').boundingBox();
	expect(table?.width).toBeLessThanOrEqual(1280);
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

test('organizers create tasks with the New task button', async ({ page }) => {
	// Mock data: the signed-in user organizes the tasks of "touche".
	await page.goto('/tasks');

	await page.getByRole('button', { name: 'New task' }).click();

	const dialog = page.getByRole('dialog', { name: 'New task' });
	await expect(dialog.getByRole('heading', { name: 'Before you start' })).toBeVisible();
	await dialog.getByRole('button', { name: 'Next' }).click();
	await dialog.getByRole('textbox', { name: 'Name' }).fill('News Bias 2026');
	await dialog.getByRole('textbox', { name: 'Description' }).fill('Detect biased news.');
	await dialog.getByRole('button', { name: 'Next' }).click();
	await dialog.getByRole('button', { name: 'Create task' }).click();

	// The demo keeps the new task in memory only, so its pages cannot load it; the API can.
	await expect(page).toHaveURL('/tasks/news-bias-2026/admin/datasets');
	await expect(page.getByText('Task created')).toBeVisible();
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

test('further editions of a task grey out the repeated name but keep the year', async ({
	page
}) => {
	await page.goto('/tasks');

	const rows = page.locator('tbody tr');
	// Sorted by name, the editions 2019…2025 of the first task follow each other.
	await expect(rows.nth(0).locator('.muted')).toHaveCount(0);
	await expect(rows.nth(1).locator('.muted')).toHaveText(
		'Advertisement in Retrieval-Augmented Generation'
	);
	await expect(rows.nth(6).getByRole('link')).toHaveText(
		'Advertisement in Retrieval-Augmented Generation 2025'
	);
	// The next task starts a new series.
	await expect(rows.nth(7).locator('.muted')).toHaveCount(0);
	const color = (selector: string) =>
		rows
			.nth(1)
			.locator(selector)
			.first()
			.evaluate((node) => getComputedStyle(node).color);
	expect(await color('.muted')).not.toBe(await color('a'));

	// Every edition shows its description.
	for (const index of [0, 1, 6, 7]) {
		await expect(rows.nth(index).locator('.description')).toBeVisible();
	}

	// Search finds a task by its description.
	const search = page.getByRole('combobox', { name: 'Filter Tasks' });
	await search.fill('advertisements in retrieval');
	await search.press('Enter');
	await expect(page.getByRole('status').filter({ hasText: 'rows' })).toContainText('7 of 140 rows');
});

test('on a phone the tasks are cards that open the task and New task floats', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/tasks');

	await expect(page.locator('table')).toBeHidden();
	const cards = page.getByRole('list', { name: 'Tasks' }).getByRole('listitem');
	await expect(cards).toHaveCount(140);
	await expect(page.getByRole('combobox', { name: 'Filter Tasks' })).toHaveAttribute(
		'placeholder',
		'Filter by task name'
	);

	const search = page.getByRole('combobox', { name: 'Filter Tasks' });
	await search.fill('diarization');
	await search.press('Enter');
	await expect(cards).toHaveCount(7);
	await expect(cards.first()).toContainText('PAN');
	await expect(cards.first()).toContainText('submission');

	const button = await page.getByRole('button', { name: 'New task' }).boundingBox();
	expect(Math.round((button?.y ?? 0) + (button?.height ?? 0))).toBe(812 - 16);

	// The whole card is the link, not only the title.
	const name = (await cards.first().getByRole('link').innerText()).trim();
	await cards.first().click({ position: { x: 200, y: 70 } });
	await expect(page).toHaveURL(/\/tasks\/[^/]+$/);
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
});

test('a dataset row unfolds its description, links and files', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/datasets');
	const name = 'advertisement-in-retrieval-augmented-generation-2019-spot-check';

	const toggle = page.getByRole('button', { name: `Details of ${name}`, exact: true });
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');

	const details = page.locator('tr.details-row');
	await expect(details).toContainText(
		'A spot check dataset of Advertisement in Retrieval-Augmented'
	);
	await expect(details).toContainText('IR Datasets ID');
	await expect(details.getByRole('link', { name: 'Zenodo (inputs)' })).toHaveAttribute(
		'href',
		/^https:\/\/zenodo\.org\//
	);

	const files = details.getByRole('region', { name: 'Files' });
	await expect(files).toContainText('$inputDir');
	await expect(files).toContainText('Input directory');
	await expect(files).toContainText('inputs.jsonl');
	await expect(files).toContainText('1.2 MB (1,178,800 bytes)');

	await files.getByRole('button', { name: 'Copy md5 of inputs.jsonl' }).click();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		'68649f203dd1e7ae111ef81a9b8de34c'
	);

	// The group of a mount point can be collapsed.
	await files.getByText('Input directory').click();
	await expect(files.getByText('inputs.jsonl', { exact: true })).toBeHidden();

	await toggle.click();
	await expect(details).toHaveCount(0);
});

test('on a phone the datasets are cards that unfold their details', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/datasets');

	const cards = page.getByRole('list', { name: 'Datasets' }).getByRole('listitem');
	await expect(cards).toHaveCount(560);
	await expect(cards.nth(1)).toContainText('Task');
	await expect(cards.nth(1)).toContainText('Public Training');

	await cards
		.nth(1)
		.getByRole('button', { name: /^Details of / })
		.click();
	await expect(cards.nth(1).getByRole('region', { name: 'Files' })).toContainText('inputs.jsonl');

	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth
	);
	expect(overflow).toBe(false);
});

test('a wide leaderboard scrolls sideways and keeps the details buttons in view', async ({
	page
}) => {
	await page.setViewportSize({ width: 820, height: 800 });
	await page.goto('/tasks/author-diarization-2019');

	const scroller = page.locator('.scroller');
	await expect(scroller).toHaveClass(/overflowing/);
	const toggle = page.locator('tbody tr').first().locator('.toggle');
	const box = await scroller.boundingBox();
	for (const scrollLeft of [0, 200]) {
		await scroller.evaluate((node, left) => (node.scrollLeft = left), scrollLeft);
		const button = await toggle.boundingBox();
		expect(button!.x + button!.width).toBeLessThanOrEqual(box!.x + box!.width);
	}

	// Wide enough, the table neither scrolls nor loses its sticky page header.
	await page.setViewportSize({ width: 1600, height: 800 });
	await expect(scroller).not.toHaveClass(/overflowing/);
});
