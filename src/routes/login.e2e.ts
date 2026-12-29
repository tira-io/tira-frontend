import { FRONTEND_URL, mockBackends, requestsTo, signInOnNextLoad } from '#lib/testing/backends.ts';
import { expect, test } from '#lib/testing/e2e.ts';

test.use({ baseURL: FRONTEND_URL });

const accountMenu = { name: 'Account menu for Jo Doe' };

test('signing in returns to the page and is valid for both APIs', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks?from=here');
	await page.getByRole('link', { name: 'Sign in' }).click();

	await expect(page.getByRole('button', accountMenu)).toBeVisible();
	await expect(page).toHaveURL('/tasks?from=here');
	await expect(page.getByRole('link', { name: 'Live Task' })).toBeVisible();

	// The token goes to the v1 API and nowhere else.
	expect(backends.requests).toContainEqual({
		host: 'api.test',
		endpoint: 'GET /v1/user',
		authorization: 'Bearer t1'
	});
	const others = backends.requests.filter(({ host }) => host !== 'api.test');
	expect(others.filter(({ authorization }) => authorization)).toEqual([]);

	// The code is not left behind in the history.
	await page.goBack();
	expect(page.url()).not.toContain('code=');
});

test('a sign-in that this tab has not started is refused', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/login?code=c1&state=somebody-else');

	await expect(page.getByRole('alert')).toContainText('You are not signed in yet');
	await expect(page).toHaveURL('/login?next=%2F');
	expect(requestsTo(backends, 'api.test')).toEqual([]);

	await page.getByRole('button', { name: 'Sign in again' }).click();
	await expect(page.getByRole('button', accountMenu)).toBeVisible();
	await expect(page).toHaveURL('/');
});

test('a sign-in that does not return to localhost opens only on request', async ({ page }) => {
	await mockBackends(page);
	const remoteLogin = 'https://login.test/auth/discourse/login';
	await page.context().route('https://api.test/.well-known/tira-configuration', (route) =>
		route.fulfill({
			headers: { 'access-control-allow-origin': '*' },
			json: {
				loginProviders: [{ name: 'discourse', url: remoteLogin }],
				tokenUrl: 'https://api.test/auth/token'
			}
		})
	);
	await page.context().route('https://login.test/**', (route) => route.fulfill({ body: 'Forum' }));

	await page.goto('/login?next=/tasks');
	await expect(page.getByRole('alert')).toContainText('Signing in does not work on localhost');
	await expect(page).toHaveURL('/login?next=/tasks');

	await page.getByRole('button', { name: 'Sign in anyway' }).click();
	await expect(page).toHaveURL(/^https:\/\/login\.test\/auth\/discourse\/login\?state=[\w-]{36}$/);
});

test('an expired sign-in makes the user a guest, who still sees the public pages', async ({
	page
}) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks');
	await signInOnNextLoad(page, backends, 'expired');
	await page.goto('/tasks');

	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Archive Task' })).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('tira-access-token'))).toBeNull();
});

test('somebody else in the forum ends the sign-in', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/tasks');
	await signInOnNextLoad(page, backends);
	backends.forumUser = 'alex';
	await page.goto('/tasks');

	// The page may show "Sign in" before the check of the viewer has ended, so wait for the revoke.
	await expect.poll(() => backends.tokens.size).toBe(0);
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('signing out ends the token and the session of the forum', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/login?next=/tasks');
	await page.getByRole('button', accountMenu).click();
	await page.getByRole('button', { name: 'Sign out' }).click();

	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Archive Task' })).toBeVisible();
	expect(backends.tokens.size).toBe(0);
	expect(backends.forumUser).toBeUndefined();
});
