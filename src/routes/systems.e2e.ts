import { expect, test } from '#lib/testing/e2e.ts';

test('the systems table is compact and shows team, system and task pills', async ({ page }) => {
	await page.goto('/systems');

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Systems');
	await expect(page.locator('thead th')).toHaveText(['Team', 'System', 'Tasks']);
	const row = await page.locator('tbody tr').first().boundingBox();
	expect(row?.height).toBeLessThanOrEqual(30);

	await page.getByRole('combobox', { name: 'Filter Systems' }).fill('chocolate-manager');
	await page.keyboard.press('Enter');
	await page.getByRole('link', { name: 'clickbait-spoiling-2021' }).click();
	await expect(page).toHaveURL(/\/tasks\/clickbait-spoiling-2021$/);
});

test('a team links to the list of its systems', async ({ page }) => {
	await page.goto('/systems');
	await page.getByRole('combobox', { name: 'Filter Systems' }).fill('chocolate-manager');
	await page.keyboard.press('Enter');
	await page.getByRole('link', { name: 'clark-kent' }).click();

	await expect(page).toHaveURL(/\/teams\/clark-kent$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('clark-kent');
	await expect(page.getByRole('link', { name: 'chocolate-manager' })).toBeVisible();
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Teams', 'clark-kent']);
});

test('a Docker system shows its details', async ({ page }) => {
	await page.goto('/systems');
	await page.getByRole('combobox', { name: 'Filter Systems' }).fill('chocolate-manager');
	await page.keyboard.press('Enter');
	await page.getByRole('link', { name: 'chocolate-manager' }).click();

	await expect(page).toHaveURL(/\/teams\/clark-kent\/chocolate-manager$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('chocolate-manager');
	await expect(page.locator('code').first()).toContainText('docker.io/webis/');
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Teams', 'clark-kent', 'chocolate-manager']);
});

test('a system without details and with spaces in its name has a page', async ({ page }) => {
	await page.goto('/teams/clark-kent/default%20upload');

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('default upload');
	await expect(page.getByText('Upload systems have no further public details.')).toBeVisible();
});

test('the teams list sums up the systems of each team', async ({ page }) => {
	await page.goto('/teams');

	await expect(page.locator('thead th')).toHaveText(['Team', 'Systems', 'Tasks']);
	await page.getByRole('combobox', { name: 'Filter Teams' }).fill('clark-kent');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('link', { name: 'clark-kent', exact: true })).toHaveAttribute(
		'href',
		'/teams/clark-kent'
	);
});
