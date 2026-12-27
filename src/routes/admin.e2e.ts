import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: the signed-in user organizes the tasks of "touche", not those of "pan". The demo
// keeps changes made in the Admin area in memory, so each test starts from the mock data again.
const TASK = '/tasks/advertisement-in-retrieval-augmented-generation-2023';
const OTHER_TASK = '/tasks/author-diarization-2025';

const taskViews = (page: import('@playwright/test').Page) =>
	page.getByRole('navigation', { name: 'Task views' });

test('organizers see the Admin view of their tasks only', async ({ page }) => {
	await page.goto(TASK);
	await taskViews(page).getByRole('link', { name: 'Admin' }).click();

	await expect(page).toHaveURL(`${TASK}/admin`);
	await expect(taskViews(page).getByRole('link', { name: 'Admin' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expect(page.getByRole('heading', { name: 'Task settings' })).toBeVisible();
	const rail = page.getByRole('navigation', { name: 'Admin sections' });
	await expect(rail.getByRole('link')).toHaveText([
		'Task settings',
		/Datasets \d+/,
		/Reviews \d+/,
		/Teams \d+/,
		/Jobs \d+/
	]);

	await page.goto(OTHER_TASK);
	await expect(taskViews(page).getByRole('link', { name: 'Leaderboard' })).toBeVisible();
	await expect(taskViews(page).getByRole('link', { name: 'Admin' })).toHaveCount(0);

	await page.goto(`${OTHER_TASK}/admin`);
	await expect(
		page.getByRole('heading', { level: 2, name: 'Error 403: Only the organizers manage this task' })
	).toBeVisible();
});

test('editing the task opens its form filled in and saves it', async ({ page }) => {
	await page.goto(`${TASK}/admin`);
	await page.getByRole('button', { name: 'Edit task' }).click();

	const dialog = page.getByRole('dialog', { name: 'Edit task' });
	await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue(
		'Advertisement in Retrieval-Augmented Generation 2023'
	);
	await dialog.getByRole('textbox', { name: 'Name' }).fill('Ads in RAG 2023');
	await dialog.getByRole('button', { name: 'Next' }).click();
	await dialog.getByRole('button', { name: 'Save changes' }).click();

	await expect(dialog).toBeHidden();
	await expect(page.getByText('Task saved')).toBeVisible();
	await expect(page.getByRole('definition').filter({ hasText: 'Ads in RAG 2023' })).toBeVisible();
});

test('"New dataset" explains the command line client instead of opening a form', async ({
	page
}) => {
	await page.goto(`${TASK}/admin/datasets`);
	await page.getByRole('button', { name: 'New dataset' }).click();

	const dialog = page.getByRole('dialog', { name: 'New dataset' });
	await expect(dialog).toContainText('tira-cli dataset-submission');
	await expect(dialog).toContainText(`--task ${TASK.split('/').pop()}`);
	await expect(dialog.getByRole('link', { name: 'Read the documentation' })).toHaveAttribute(
		'href',
		/docs\.tira\.io\/organizers\/organizing-tasks\.html#add-a-dataset$/
	);
	await expect(page.getByRole('dialog', { name: 'Edit dataset' })).toHaveCount(0);

	await dialog.getByRole('button', { name: 'Done' }).click();
	await expect(dialog).toBeHidden();
});

test('datasets are edited and deleted from one table', async ({ page }) => {
	await page.goto(`${TASK}/admin/datasets`);
	const table = page.getByRole('table', { name: 'Datasets' });
	await expect(table.locator('tbody tr')).toHaveCount(4);

	const editButton = table.getByRole('button', { name: /^Edit / }).first();
	const name = ((await editButton.getAttribute('aria-label')) ?? '').replace(/^Edit /, '');

	// Edit: the form, filled in
	await editButton.click();
	const edit = page.getByRole('dialog', { name: 'Edit dataset' });
	await expect(edit.getByRole('textbox', { name: 'Name' })).toHaveValue(name);
	await edit.getByRole('textbox', { name: 'Name' }).fill('Renamed dataset');
	await edit.getByRole('button', { name: 'Next' }).click();
	await edit.getByRole('button', { name: 'Next' }).click();
	await edit.getByRole('button', { name: 'Save changes' }).click();

	await expect(edit).toBeHidden();
	await expect(page.getByText('Dataset saved')).toBeVisible();
	await expect(table.getByText('Renamed dataset', { exact: true })).toBeVisible();

	// Delete, after confirming
	await page.getByRole('button', { name: 'Delete Renamed dataset' }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete dataset' });
	await expect(confirm).toContainText('Renamed dataset');
	await confirm.getByRole('button', { name: 'Delete dataset' }).click();

	await expect(confirm).toBeHidden();
	await expect(page.getByText('Dataset deleted')).toBeVisible();
	await expect(table.locator('tbody tr')).toHaveCount(3);
});

test('the monitor sections list what needs attention', async ({ page }) => {
	await page.goto(`${TASK}/admin/reviews`);
	await expect(page.getByRole('heading', { name: 'Reviews' })).toBeVisible();
	await expect(page.getByRole('table', { name: 'Datasets with runs to review' })).toBeVisible();

	await page
		.getByRole('navigation', { name: 'Admin sections' })
		.getByRole('link', { name: /Teams/ })
		.click();
	await expect(page).toHaveURL(`${TASK}/admin/teams`);
	await expect(page.getByRole('table', { name: 'Registered teams' })).toBeVisible();

	await page
		.getByRole('navigation', { name: 'Admin sections' })
		.getByRole('link', { name: /Jobs/ })
		.click();
	await expect(page.getByRole('heading', { name: 'Jobs' })).toBeVisible();
	// Workers are shown to TIRA admins only.
	await expect(page.getByRole('heading', { name: 'Workers' })).toHaveCount(0);
});

test('on phones the sections are a row of links above the content', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto(`${TASK}/admin`);

	const rail = page.getByRole('navigation', { name: 'Admin sections' });
	await expect(rail).toBeVisible();
	await rail.getByRole('link', { name: /Datasets/ }).click();
	await expect(page).toHaveURL(`${TASK}/admin/datasets`);

	// Nothing makes the page wider than the phone.
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
