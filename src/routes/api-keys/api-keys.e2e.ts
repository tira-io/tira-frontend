import { FRONTEND_URL, mockBackends, requestsTo, signInOnNextLoad } from '#lib/testing/backends.ts';
import { expect, test } from '#lib/testing/e2e.ts';

test.use({ baseURL: FRONTEND_URL });

test('guests are asked to sign in', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/api-keys');

	await expect(page.getByRole('main').getByRole('link', { name: 'Sign in' })).toBeVisible();
	expect(requestsTo(backends, 'api.test')).not.toContain('GET /v1/tokens');
});

test('creating an API key shows the secret once and revoking removes the key', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/');
	await signInOnNextLoad(page, backends);
	await page.goto('/api-keys');

	await expect(page.getByText('You have no API key yet.')).toBeVisible();
	await expect(page.getByText('This session')).toBeVisible();

	await page.getByRole('button', { name: 'Create API key' }).click();
	await page.getByLabel('Name', { exact: true }).fill('CI');
	// Everything is ticked at first.
	await expect(page.getByLabel('Team team-a')).toBeChecked();
	for (const label of [
		'Read datasets',
		'Read organizations',
		'Change organizations',
		'Change tasks',
		'Read your account'
	]) {
		await page.getByLabel(label).uncheck();
	}
	await page.getByRole('dialog').getByRole('button', { name: 'Create API key' }).click();

	await expect(page.getByTestId('api-key-secret')).toHaveText('tira_secret');
	expect(backends.apiKeys[0].attributes).toMatchObject({
		name: 'CI',
		scopes: ['tasks:read'],
		groups: ['tira_vm_team-a']
	});

	await page.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByText('tira_secret')).toHaveCount(0);
	const row = page.getByRole('row', { name: /CI/ });

	await row.getByRole('button', { name: 'Revoke' }).click();
	await page.getByRole('button', { name: 'Revoke key' }).click();
	await expect(page.getByText('You have no API key yet.')).toBeVisible();
	expect(backends.apiKeys).toEqual([]);
});

test('the account menu leads to the API keys', async ({ page }) => {
	const backends = await mockBackends(page);
	await page.goto('/');
	await signInOnNextLoad(page, backends);
	await page.goto('/');

	await page.getByRole('button', { name: 'Account menu for Jo Doe' }).click();
	await page.getByRole('link', { name: 'Your API keys' }).click();
	await expect(page).toHaveURL('/api-keys');
	await expect(page.getByRole('heading', { name: 'API keys', exact: true })).toBeVisible();
});
