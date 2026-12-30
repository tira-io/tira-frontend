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
		page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Evaluations' })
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

	// The status icons and the files have a column of their own, right after the team.
	const headers = page.locator('thead th');
	const team = await headers.evaluateAll((ths) =>
		ths.findIndex((th) => th.textContent?.trim() === 'Team')
	);
	await expect(headers.nth(team + 1)).toHaveText('Info');
	await expect(page.getByRole('columnheader', { name: 'Files' })).toHaveCount(0);
	const info = own.locator('td').nth(team + 1);
	await expect(info.getByRole('img', { name: /published/i })).toHaveCount(1);
	await expect(info.getByRole('link', { name: /^Download run/ })).toBeVisible();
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
	const displayed = page.getByRole('button', { name: /^Displayed runs/ });
	await expect(displayed).toHaveAccessibleName('Displayed runs 2 runs');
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
	await displayed.click();
	await page.getByRole('checkbox', { name: /^sample-team/ }).uncheck();
	await page.keyboard.press('Escape');
	await expect(displayed).toHaveAccessibleName('Displayed runs samrad17');
	await expect(page).toHaveURL(/systems=samrad17[^,]*$/);
});

test('without a choice, the two best systems are compared, and more can be added', async ({
	page
}) => {
	await page.goto(`${TASK}/compare`);

	const displayed = page.getByRole('button', { name: /^Displayed runs/ });
	await expect(displayed).toHaveAccessibleName('Displayed runs 2 runs');

	// The list stays open, so several runs can be added in one go.
	await displayed.click();
	const runs = page.getByRole('list', { name: 'Runs', exact: true }).getByRole('checkbox');
	await expect(runs.first()).toBeChecked();
	await page.getByRole('searchbox', { name: 'Search runs' }).fill('wang');
	await page.getByRole('checkbox', { name: /^wang16/ }).check();
	await page.getByRole('searchbox', { name: 'Search runs' }).fill('');
	// There is no limit: a fourth system gets a style of its own.
	await runs.and(page.locator(':not(:checked)')).first().check();
	await expect(page.getByText('4 of')).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(displayed).toHaveAccessibleName('Displayed runs 4 runs');
	await expect(page.getByRole('img', { name: /Bar chart of 6 measures/ })).toBeVisible();
});

test('the datasets of a task open their leaderboards', async ({ page }) => {
	await page.goto(`${TASK}/datasets`);

	const datasets = page.getByRole('list', { name: 'Datasets of this task' }).getByRole('listitem');
	await expect(datasets).toHaveCount(4);
	await expect(datasets.filter({ hasText: 'Shown in evaluations' })).toContainText(
		'author-diarization-2025-test'
	);

	await datasets
		.filter({ hasText: 'author-diarization-2025-training' })
		.getByRole('link', { name: 'View evaluations' })
		.click();
	await expect(page).toHaveURL(/\/evaluations\/author-diarization-2025-training-/);
	await expect(page.getByRole('combobox', { name: 'Dataset' })).toHaveValue(
		/author-diarization-2025-training-/
	);
	await expect(page.locator('tbody tr')).toHaveCount(8);
});

test('the dataset selector switches the leaderboard', async ({ page }) => {
	await page.goto(TASK);

	await page.getByRole('combobox', { name: 'Dataset' }).selectOption({ index: 0 });
	await expect(page).toHaveURL(/\/evaluations\/author-diarization-2025-[^/]+$/);
	await expect(page.locator('tbody tr')).toHaveCount(8);
});

test('the filters stay when the dataset changes', async ({ page }) => {
	await page.goto(TASK);

	const search = page.getByRole('combobox', { name: 'Filter Runs' });
	await search.fill('micro-f:>0.15');
	await search.press('Enter');
	await search.fill('s');
	await search.press('Enter');
	const pills = page.getByRole('list', { name: 'Active filters' }).getByRole('listitem');
	await expect(pills).toHaveCount(2);

	await page.getByRole('combobox', { name: 'Dataset' }).selectOption({ index: 0 });
	await expect(page).toHaveURL(/\/evaluations\/author-diarization-2025-[^/?]+\?filter=/);
	await expect(pills).toHaveCount(2);
	await expect(pills.first()).toContainText('micro-f');

	// Back on the first dataset, too.
	await page.getByRole('combobox', { name: 'Dataset' }).selectOption(TEST_DATASET);
	await expect(page).toHaveURL(new RegExp(`/evaluations/${TEST_DATASET}\\?filter=`));
	await expect(pills).toHaveCount(2);
	await expect(page.locator('tbody tr')).toHaveCount(6);
});

test('an unknown dataset of a task shows a 404', async ({ page }) => {
	const response = await page.goto(`${TASK}/evaluations/does-not-exist`);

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

test('the demo user submits as their team and gets the token only when revealing it', async ({
	page
}) => {
	await page.goto(TASK);

	await page.getByRole('button', { name: 'Submit' }).click();
	// The dialog's name follows the chosen type, so it is found by its role alone.
	const wizard = page.getByRole('dialog');
	await expect(wizard.getByText('demo-team', { exact: true })).toBeVisible();

	await wizard.getByRole('radio', { name: /^Docker image/ }).click();
	await wizard.getByRole('button', { name: 'Next' }).click();
	await expect(wizard.getByText('tira_demo_0001_not-a-real-key')).toBeHidden();

	await wizard.getByRole('button', { name: 'Show token' }).click();
	await expect(wizard.getByText('tira_demo_0001_not-a-real-key', { exact: true })).toBeVisible();
});

test('a signed-out user is sent to sign in by the Submit button', async ({ page }) => {
	await page.goto(TASK);
	await page.getByRole('button', { name: 'Account menu for Demo User' }).click();
	await page.getByRole('button', { name: 'Sign out' }).click();

	await expect(page.getByRole('link', { name: 'Submit' })).toHaveAttribute(
		'href',
		`/login?next=${encodeURIComponent(TASK)}`
	);
});
