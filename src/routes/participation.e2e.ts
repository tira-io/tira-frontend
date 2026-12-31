import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: the demo user is signed in as a member of "demo-team". The demo makes up two
// anonymous uploads (one with ir_metadata, one without) and keeps claims in memory, so each test
// starts from the mock data again.
const WITH_METADATA = '00000000-0000-4000-8000-000000000001';
const WITHOUT_METADATA = '00000000-0000-4000-8000-000000000002';

test('an anonymous upload is opened from the hash and claimed into a new upload group', async ({
	page
}) => {
	await page.goto(`/claim#${WITH_METADATA}`);

	await expect(page).toHaveTitle('Claim an upload · TIRA');
	await expect(page.getByRole('heading', { name: 'The upload' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Download the run' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Git repository' })).toBeVisible();

	await page.getByRole('button', { name: 'ir-metadata.yml' }).click();
	await expect(page.getByText('repository: https://github.com/tira-io/tira')).toBeVisible();

	// The team already has an upload group, which is offered first.
	await page.getByText('A new approach', { exact: true }).click();
	await expect(page.getByRole('radio', { name: 'A new approach' })).toBeChecked();
	await page.getByRole('textbox', { name: 'Name of the approach' }).fill('BM25 baseline');
	await page.getByRole('textbox', { name: 'Description' }).fill('BM25 with default parameters.');
	await page.getByRole('button', { name: 'Claim run' }).click();

	await expect(page.getByText(/now belongs to team demo-team/)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open your run uploads' })).toHaveAttribute(
		'href',
		/\/submissions\/demo-team\/uploads\?group=/
	);
});

test('a pasted ID is looked up and kept in the hash, never in the path or query', async ({
	page
}) => {
	await page.goto('/claim');

	await page.getByRole('textbox', { name: 'Ownership ID' }).fill(` ${WITHOUT_METADATA} `);
	await page.getByRole('button', { name: 'Show upload' }).click();

	await expect(page.getByRole('heading', { name: 'The upload' })).toBeVisible();
	await expect(page.getByRole('heading', { name: /ir_metadata/ })).toHaveCount(0);
	const url = new URL(page.url());
	expect(url.pathname).toBe('/claim');
	expect(url.search).toBe('');
	expect(url.hash).toBe(`#${WITHOUT_METADATA}`);
});

test('an unknown ID is reported', async ({ page }) => {
	await page.goto('/claim#ffffffff-0000-4000-8000-000000000000');

	await expect(page.getByText(/No upload has this ID/)).toBeVisible();
});

test('guests are asked to sign in before they claim', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Account menu for Demo User' }).click();
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

	await page.goto(`/claim#${WITH_METADATA}`);

	await expect(page.getByRole('main').getByRole('link', { name: 'Sign in' })).toHaveAttribute(
		'href',
		'/login?next=%2Fclaim'
	);
	await expect(page.getByRole('button', { name: 'Claim run' })).toHaveCount(0);
});

test('the ID is back after signing in, although the sign-in never saw it', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Account menu for Demo User' }).click();
	await page.getByRole('button', { name: 'Sign out' }).click();
	await page.goto(`/claim#${WITH_METADATA}`);

	await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();

	await expect(page.getByRole('button', { name: 'Claim run' })).toBeVisible();
	const url = new URL(page.url());
	expect(url.pathname).toBe('/claim');
	expect(url.search).toBe('');
	expect(url.hash).toBe(`#${WITH_METADATA}`);
	// Taken once: a later visit to the bare page starts empty.
	expect(await page.evaluate(() => sessionStorage.getItem('tira-pending-claim'))).toBeNull();
});

test("the client's link to /claim-submission/<id> opens the upload, with the ID in the hash", async ({
	page
}) => {
	await page.goto(`/claim-submission/${WITH_METADATA}`);

	await expect(page.getByRole('heading', { name: 'The upload' })).toBeVisible();
	const url = new URL(page.url());
	expect(url.pathname).toBe('/claim');
	expect(url.hash).toBe(`#${WITH_METADATA}`);
});

// Mock data: "archive-query-log-2025" accepts registered teams only, and the demo user has none.
test('a user without a team registers one and can then submit', async ({ page }) => {
	await page.goto('/tasks/archive-query-log-2025');

	await page.getByRole('button', { name: 'Register' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await dialog.getByRole('textbox', { name: 'Team name' }).fill('Query Loggers');
	await dialog.getByRole('textbox', { name: 'Email' }).fill('team@example.org');
	await dialog.getByRole('textbox', { name: 'Affiliation' }).fill('Example University');
	await dialog.getByRole('textbox', { name: 'Country' }).fill('Germany');
	await dialog.getByRole('button', { name: 'Register team' }).click();

	await expect(dialog).toBeHidden();
	await expect(
		page.getByText('You are registered as query-loggers and can submit now.')
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Submissions' })).toBeVisible();
	await page.getByRole('link', { name: 'Submissions' }).click();
	await expect(page.getByText('query-loggers').first()).toBeVisible();
});
