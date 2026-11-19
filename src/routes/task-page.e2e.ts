import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: "Author Diarization 2025" has four datasets; its test dataset has eight runs, sorted
// by micro-f. The runs of "sample-team" belong to the signed-in user.
const TASK = '/tasks/author-diarization-2025';
const TEST_DATASET = 'author-diarization-2025-test-20250311-test';

test('the task page shows its header and the leaderboard of the test dataset', async ({ page }) => {
	await page.goto(TASK);

	await expect(
		page.getByRole('heading', { level: 1, name: 'Author Diarization 2025' })
	).toBeVisible();
	await expect(page.getByRole('list', { name: 'Key figures' })).toContainText('Years 2025');
	await expect(page.getByRole('link', { name: 'Task website' })).toHaveAttribute(
		'target',
		'_blank'
	);
	await expect(
		page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Leaderboard' })
	).toHaveAttribute('aria-current', 'page');
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Tasks', 'Author Diarization 2025']);

	await expect(page.getByRole('combobox', { name: 'Dataset' })).toHaveValue(TEST_DATASET);
	const rows = page.locator('tbody tr');
	await expect(rows).toHaveCount(8);
	await expect(page.getByRole('columnheader', { name: 'micro-f' })).toHaveAttribute(
		'aria-sort',
		'descending'
	);

	// The best score of a measure is emphasized: the first row leads by micro-f.
	const microF = await page
		.locator('thead th')
		.evaluateAll((headers) => headers.findIndex((th) => th.textContent?.trim() === 'micro-f'));
	const firstMicroF = rows.first().locator('td').nth(microF);
	await expect(firstMicroF.locator('.best')).toHaveCount(1);

	// The user's own run is highlighted and labeled.
	const own = page.locator('tbody tr.highlight');
	await expect(own).toHaveCount(1);
	await expect(own).toContainText('sample-team');
	await expect(own).toContainText('Your run');
});

test('the leaderboard has no pagination and columns can be hidden', async ({ page }) => {
	await page.goto(TASK);

	await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0);
	await expect(page.getByText('Rows per page')).toHaveCount(0);

	await page.getByRole('button', { name: 'Columns' }).click();
	await page.getByRole('checkbox', { name: 'micro-recall' }).uncheck();
	await page.keyboard.press('Escape');

	await expect(page.getByRole('columnheader', { name: 'micro-recall' })).toHaveCount(0);
	await expect(page.getByRole('columnheader', { name: 'macro-recall' })).toBeVisible();
});

test('a run unfolds its details', async ({ page }) => {
	await page.goto(TASK);

	const toggle = page.getByRole('button', { name: 'Details of sample-team' });
	await toggle.click();

	const details = page.locator('tr.details-row');
	await expect(details).toContainText('Uploaded run file');
	await expect(details.getByRole('table', { name: 'Scores of sample-team' })).toBeVisible();
	await expect(details.getByRole('link', { name: 'Download run' })).toHaveAttribute(
		'href',
		/download\/.*\.zip$/
	);
});

test('selected runs are compared in charts that can be shared', async ({ page }) => {
	await page.goto(TASK);

	await page.getByRole('checkbox', { name: /^Select samrad17/ }).check();
	await page.getByRole('checkbox', { name: /^Select sample-team/ }).check();
	await expect(page.getByText('2 selected')).toBeVisible();
	await page.getByRole('link', { name: 'Compare selected' }).click();

	await expect(page).toHaveURL(new RegExp(`/compare/${TEST_DATASET}\\?systems=samrad17`));
	const chips = page.getByRole('list', { name: 'Compared systems' }).getByRole('listitem');
	await expect(chips).toHaveText(['samrad17', 'sample-team']);
	await expect(page.getByRole('list', { name: 'Summary' })).toContainText('best on');
	await expect(page.getByRole('img', { name: /Bar chart of 6 measures/ })).toBeVisible();

	// The same values as a table, the accessible alternative to the chart.
	await page.getByRole('button', { name: 'Show table' }).click();
	const table = page.getByRole('table', { name: 'Scores of the compared systems' });
	await expect(table.locator('tbody tr')).toHaveCount(2);

	// Precision against recall, per family of measures.
	await page.getByText('Precision vs recall').click();
	await expect(page.getByRole('img', { name: /Scatter plot of micro-precision/ })).toBeVisible();
	await page.getByText('Macro', { exact: true }).click();
	await expect(page.getByRole('img', { name: /Scatter plot of macro-precision/ })).toBeVisible();

	// Removing a system updates the shareable URL.
	await page.getByRole('button', { name: 'Remove sample-team from the comparison' }).click();
	await expect(chips).toHaveText(['samrad17']);
	await expect(page).toHaveURL(/systems=samrad17[^,]*$/);
});

test('without a choice, the two best systems are compared, and more can be added', async ({
	page
}) => {
	await page.goto(`${TASK}/compare`);

	const chips = page.getByRole('list', { name: 'Compared systems' }).getByRole('listitem');
	await expect(chips).toHaveCount(2);
	await expect(chips.first()).toHaveText('samrad17');

	await page.getByRole('button', { name: 'Add system' }).click();
	await page.getByRole('searchbox', { name: 'Search systems' }).fill('wang');
	await page.getByRole('button', { name: /^wang16/ }).click();
	await expect(chips).toHaveCount(3);

	// There is no limit: a fourth system gets a style of its own.
	await page.getByRole('button', { name: 'Add system' }).click();
	await page
		.getByRole('list', { name: 'Systems', exact: true })
		.getByRole('button')
		.first()
		.click();
	await expect(chips).toHaveCount(4);
	await expect(page.getByRole('img', { name: /Bar chart of 6 measures/ })).toBeVisible();
});

test('the datasets of a task open their leaderboards', async ({ page }) => {
	await page.goto(`${TASK}/datasets`);

	const datasets = page.getByRole('list', { name: 'Datasets of this task' }).getByRole('listitem');
	await expect(datasets).toHaveCount(4);
	await expect(datasets.filter({ hasText: 'Shown on leaderboard' })).toContainText(
		'author-diarization-2025-test'
	);

	await datasets
		.filter({ hasText: 'author-diarization-2025-training' })
		.getByRole('link', { name: 'View leaderboard' })
		.click();
	await expect(page).toHaveURL(/\/leaderboard\/author-diarization-2025-training-/);
	await expect(page.getByRole('combobox', { name: 'Dataset' })).toHaveValue(
		/author-diarization-2025-training-/
	);
	await expect(page.locator('tbody tr')).toHaveCount(8);
});

test('the dataset selector switches the leaderboard', async ({ page }) => {
	await page.goto(TASK);

	await page.getByRole('combobox', { name: 'Dataset' }).selectOption({ index: 0 });
	await expect(page).toHaveURL(/\/leaderboard\/author-diarization-2025-[^/]+$/);
	await expect(page.locator('tbody tr')).toHaveCount(8);
});

test('an unknown dataset of a task shows a 404', async ({ page }) => {
	const response = await page.goto(`${TASK}/leaderboard/does-not-exist`);

	// Not prerendered: the static server answers 404 and the app shows the error.
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toContainText(/not found/i);
});

test('on a phone the runs are cards and all views fit', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto(TASK);

	const cards = page.getByRole('list', { name: 'Runs' }).getByRole('listitem');
	await expect(cards).toHaveCount(8);
	await expect(cards.first().getByRole('checkbox')).toBeVisible();

	const tabs = page.getByRole('navigation', { name: 'Task views' });
	const overflow = await tabs.evaluate((nav) => nav.scrollWidth > nav.clientWidth);
	expect(overflow).toBe(false);
});
