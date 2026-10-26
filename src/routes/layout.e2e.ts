import { expect, test } from '@playwright/test';

test('the root redirects to the tasks page', async ({ page }) => {
	await page.goto('/');

	await expect(page).toHaveURL('/tasks');
	await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
});

test('the navigation marks the current page', async ({ page }) => {
	await page.goto('/datasets');

	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link', { name: 'Datasets' })).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('link', { name: 'Tasks' })).not.toHaveAttribute('aria-current');
});

test('the skip link moves focus to the main content', async ({ page }) => {
	await page.goto('/tasks');

	await page.keyboard.press('Tab');
	const skipLink = page.getByRole('link', { name: 'Skip to main content' });
	await expect(skipLink).toBeFocused();

	await page.keyboard.press('Enter');
	await expect(page.locator('main#main')).toBeFocused();
});

test('the header search submits to the search page', async ({ page }) => {
	await page.goto('/tasks');

	const search = page.getByRole('searchbox', { name: 'Search TIRA' });
	await search.fill('diarization');
	await search.press('Enter');

	await expect(page).toHaveURL('/search?q=diarization');
});

test('the header search can be cleared with the clear button', async ({ page }) => {
	await page.goto('/tasks');

	const search = page.getByRole('searchbox', { name: 'Search TIRA' });
	const clear = page.getByRole('button', { name: 'Clear search' });
	await expect(clear).toBeHidden();

	await search.fill('diarization');
	await clear.click();

	await expect(search).toHaveValue('');
	await expect(search).toBeFocused();
	await expect(clear).toBeHidden();
});

test('the footer links to the legal pages', async ({ page }) => {
	await page.goto('/tasks');

	const footer = page.getByRole('contentinfo');
	await expect(footer.getByRole('link', { name: 'Imprint' })).toHaveAttribute('href', '/imprint');
	await expect(footer.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
});
