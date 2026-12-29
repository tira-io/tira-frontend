import type { Page } from '@playwright/test';
import { FRONTEND_URL, mockBackends, requestsTo, signIn } from '#lib/testing/backends.ts';
import { expect, test } from '#lib/testing/e2e.ts';

test.use({ baseURL: FRONTEND_URL });

const TASK_LIST = 'GET /api/task-list';

async function expectTasksOf(page: Page, source: 'Archive' | 'Live') {
	const other = source === 'Live' ? 'Archive' : 'Live';
	await expect(page.getByRole('link', { name: `${source} Task` })).toBeVisible();
	await expect(page.getByRole('link', { name: `${other} Task` })).toHaveCount(0);
}

test('a visitor who is not signed in sees the archive, and nothing goes to the live system', async ({
	page
}) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks');

	await expectTasksOf(page, 'Archive');
	expect(requestsTo(backends, 'archive.test')).toContain(TASK_LIST);
	expect(requestsTo(backends, 'live.test')).toEqual([]);
	expect(requestsTo(backends, 'api.test')).toEqual([]);
});

test('a signed-in user sees the live system, and the archive is not asked', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/login');
	await expect(page).toHaveURL('/');
	backends.requests.length = 0;

	await page.goto('/tasks');

	await expectTasksOf(page, 'Live');
	expect(requestsTo(backends, 'archive.test')).toEqual([]);
});

test('signing in and out in another tab loads the page again from the other system', async ({
	page
}) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks');
	await expectTasksOf(page, 'Archive');

	const otherTab = await page.context().newPage();
	await otherTab.goto(`${FRONTEND_URL}/tasks`);
	await signIn(otherTab, backends);
	await expectTasksOf(page, 'Live');

	await otherTab.evaluate(() => localStorage.clear());
	await expectTasksOf(page, 'Archive');
});
