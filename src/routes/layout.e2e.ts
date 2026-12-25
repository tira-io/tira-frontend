import { expect, test } from '#lib/testing/e2e.ts';

test('the TIRA logo leads to the start page', async ({ page }) => {
	await page.goto('/tasks');
	await page.getByRole('link', { name: 'TIRA home' }).click();

	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'TIRA Integrated Research Architecture'
	);
});

test('the navigation marks the current page', async ({ page }) => {
	await page.goto('/datasets');

	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link', { name: 'Datasets' })).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('link', { name: 'Tasks' })).not.toHaveAttribute('aria-current');
});

test('the forum is the TIRA Discourse, and /forum forwards there', async ({ page }) => {
	await page.route('https://forum.tira.io/**', (route) =>
		route.fulfill({ contentType: 'text/html', body: '<h1>TIRA forum</h1>' })
	);
	await page.goto('/tasks');
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Forum' })
	).toHaveAttribute('href', 'https://forum.tira.io/latest');

	// Not `page.goto`, which waits for this app to hydrate: the page leaves at once.
	await page.evaluate(() => location.assign('/forum'));

	await expect(page).toHaveURL('https://forum.tira.io/latest');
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

	const search = page.getByRole('combobox', { name: 'Search TIRA' });
	await search.fill('diarization');
	await search.press('Enter');

	await expect(page).toHaveURL('/search?q=diarization');
});

test('the header search can be cleared with the clear button', async ({ page }) => {
	await page.goto('/tasks');

	const search = page.getByRole('combobox', { name: 'Search TIRA' });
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
	await expect(footer.getByRole('link', { name: 'Impressum / Terms / Privacy' })).toHaveAttribute(
		'href',
		'https://webis.de/legal.html'
	);
});

test('the breadcrumb shows the path to a detail page', async ({ page }) => {
	await page.goto('/tasks/author-diarization-2024');

	const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
	await expect(breadcrumb.getByRole('listitem')).toHaveText([
		'TIRA',
		'Tasks',
		/Author Diarization/
	]);
	await expect(breadcrumb.getByRole('link', { name: 'Tasks' })).toHaveAttribute('href', '/tasks');
	await expect(breadcrumb.getByRole('link', { name: 'TIRA' })).toHaveAttribute('href', '/');
	await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(/Author Diarization/);
	await expect(breadcrumb.getByRole('link', { name: /Author Diarization/ })).toHaveCount(0);
});

test('the breadcrumb is shown on section pages and the home page has none', async ({ page }) => {
	await page.goto('/datasets');
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Datasets']);

	await page.goto('/systems');
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Systems']);

	await page.goto('/');
	await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(0);
});

test('the breadcrumb on an error page shows the error', async ({ page }) => {
	await page.goto('/tasks/does-not-exist');

	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Error 404']);
});

test('an unknown task shows the error page', async ({ page }) => {
	await page.goto('/tasks/does-not-exist');

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Error 404: Page not found');
	await expect(page.getByRole('link', { name: 'Go to tasks' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Go back' })).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: 'Resource located' })).toContainText(
		'404'
	);
	// The file data source sends no request ID.
	await expect(page.getByText('Request ID')).toHaveCount(0);
});

test('the breadcrumb lines up with the page heading', async ({ page }) => {
	await page.setViewportSize({ width: 1600, height: 900 });

	for (const path of ['/tasks', '/tasks/author-diarization-2024']) {
		await page.goto(path);

		const crumb = await page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('listitem')
			.first()
			.boundingBox();
		const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
		expect(crumb?.x).toBe(heading?.x);
	}
});

test('the logo lines up with the content on centred and full-width pages', async ({ page }) => {
	await page.setViewportSize({ width: 1920, height: 900 });
	const left = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((node) => node.getBoundingClientRect().left);

	for (const path of ['/', '/tasks']) {
		await page.goto(path);
		const logo = await left('header .brand');
		expect(await left('main h1')).toBeCloseTo(logo, 0);
		// On a large screen the content keeps more than the minimum distance from the edge.
		expect(logo).toBeGreaterThan(32);
	}
});

test('the demo user can sign out and sign in again', async ({ page }) => {
	await page.goto('/tasks');

	const account = page.getByRole('button', { name: 'Account menu for Demo User' });
	await account.click();
	await expect(page.getByRole('list', { name: 'Teams' })).toHaveText('demo-team');

	await page.getByRole('button', { name: 'Sign out' }).click();
	const signIn = page.getByRole('link', { name: 'Sign in' });
	await expect(signIn).toBeFocused();

	await signIn.click();
	await expect(page).toHaveURL('/tasks');
	await expect(account).toBeVisible();
});

// The demo keeps "signed out" in the tab's storage, which stands in for a sign-out in another app.
test('a sign-out elsewhere shows as soon as the user comes back to the page', async ({ page }) => {
	await page.goto('/tasks');
	const account = page.getByRole('button', { name: 'Account menu for Demo User' });
	await expect(account).toBeVisible();
	await page.evaluate(() => sessionStorage.setItem('tira-demo-signed-out', '1'));
	await expect(account).toBeVisible();

	await expect(async () => {
		await page.evaluate(() => dispatchEvent(new Event('focus')));
		await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible({ timeout: 500 });
	}).toPass();
});

// Discourse returns every user to `/login?returned`; the page they came from waits in the tab.
test('coming back signed in opens the page the user signed in from', async ({ page }) => {
	await page.goto('/tasks');
	await page.evaluate(() => sessionStorage.setItem('tira-sign-in-return', '/datasets'));

	await page.goto('/login?returned');

	await expect(page).toHaveURL('/datasets');
	expect(await page.evaluate(() => sessionStorage.getItem('tira-sign-in-return'))).toBeNull();
});

test('coming back without being signed in asks, instead of redirecting in circles', async ({
	page
}) => {
	await page.goto('/tasks');
	await page.getByRole('button', { name: 'Account menu for Demo User' }).click();
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	await page.evaluate(() => sessionStorage.setItem('tira-sign-in-return', '/datasets'));

	await page.goto('/login?returned');
	await expect(page.getByRole('alert')).toContainText('You are not signed in yet');
	await page.getByRole('button', { name: 'Continue to sign in' }).click();

	await expect(page).toHaveURL('/datasets');
	await expect(page.getByRole('button', { name: 'Account menu for Demo User' })).toBeVisible();
});
