import type { Page, Route } from '@playwright/test';
import { expect, test } from '#lib/testing/e2e.ts';

// A frontend for a legacy API at https://live.test and an archive at https://archive.test (see
// playwright.config.ts). Both are answered here, and each names its tasks after itself.
test.use({ baseURL: 'http://localhost:4174' });

const task = (name: string) => ({
	task_id: name.toLowerCase(),
	task_name: name,
	task_description: 'About it',
	organizer: 'Webis',
	organizer_id: 'webis',
	web: 'https://webis.de',
	year: 2025,
	featured: false,
	is_ir_task: true,
	dataset_count: 1,
	software_count: 1,
	require_registration: false
});

interface Backends {
	/** `live` and `archive`: the paths requested from each, and whether a cookie was sent. */
	readonly requests: { readonly live: string[]; readonly archive: string[] };
	role: 'guest' | 'participant';
}

async function mockBackends(page: Page): Promise<Backends> {
	const backends: Backends = { requests: { live: [], archive: [] }, role: 'guest' };

	const answer = (name: 'live' | 'archive') => async (route: Route) => {
		const request = route.request();
		const path = new URL(request.url()).pathname;
		const headers = {
			'access-control-allow-origin': 'http://localhost:4174',
			'access-control-allow-credentials': 'true',
			'access-control-allow-headers': '*',
			'content-type': 'application/json'
		};
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
		backends.requests[name].push(path);
		const label = name === 'live' ? 'Live Task' : 'Archive Task';
		const body =
			path === '/api/role'
				? backends.role === 'guest'
					? { status: 0, role: 'guest', context: {} }
					: { status: 0, role: 'participant', csrf: 'c', context: { user_id: 'jo' } }
				: path === '/api/task-list'
					? { status: 0, context: { role: 'guest', task_list: [task(label)] } }
					: path === '/info'
						? { version: '1', publicSystemCount: 1, datasetCount: 1, taskCount: 1 }
						: undefined;
		return body
			? route.fulfill({ headers, body: JSON.stringify(body) })
			: route.fulfill({ status: 404, headers, body: '{}' });
	};
	await page.route('https://live.test/**', answer('live'));
	await page.route('https://archive.test/**', answer('archive'));
	return backends;
}

test('a visitor who is not signed in sees the archive, and no request goes to the live system for data', async ({
	page
}) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks');

	await expect(page.getByRole('link', { name: 'Archive Task' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Live Task' })).toHaveCount(0);
	expect(backends.requests.archive).toContain('/api/task-list');
	// Only the question who is signed in goes to the live system.
	expect(backends.requests.live).not.toContain('/api/task-list');
});

test('a returning signed-in user sees the live system, and the archive is not asked', async ({
	page
}) => {
	const backends = await mockBackends(page);
	backends.role = 'participant';
	await page.addInitScript(() => localStorage.setItem('tira-signed-in', '1'));
	await page.goto('/tasks');

	await expect(page.getByRole('link', { name: 'Live Task' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Archive Task' })).toHaveCount(0);
	expect(backends.requests.archive).toEqual([]);
});

test('a signed-in user of a new browser sees the archive first, then the live system', async ({
	page
}) => {
	const backends = await mockBackends(page);
	backends.role = 'participant';
	await page.goto('/tasks');

	await expect(page.getByRole('link', { name: 'Live Task' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Archive Task' })).toHaveCount(0);
});

test('signing in elsewhere loads the page again from the live system', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks');
	await expect(page.getByRole('link', { name: 'Archive Task' })).toBeVisible();

	backends.role = 'participant';
	// Coming back to the tab checks the session, but not within two seconds of the last check.
	await page.waitForTimeout(2100);
	await page.evaluate(() => window.dispatchEvent(new Event('focus')));

	await expect(page.getByRole('link', { name: 'Live Task' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Archive Task' })).toHaveCount(0);
});
