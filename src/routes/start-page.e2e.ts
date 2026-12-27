import { expect, test } from '#lib/testing/e2e.ts';

test('the start page leads to the tasks and shows the platform numbers', async ({ page }) => {
	await page.goto('/');

	// The diagram of what TIRA does, described for assistive technology.
	await expect(page.getByRole('img', { name: 'How TIRA works' })).toBeVisible();

	const numbers = page.getByRole('list', { name: 'TIRA in numbers' });
	await expect(numbers).toContainText('140 shared tasks');
	await expect(numbers).toContainText('300 evaluated systems');
	await expect(numbers).toContainText('560 datasets');
	await expect(numbers).toContainText('scientific events');

	// The first three featured tasks, with their numbers.
	const featured = page.getByRole('region', { name: 'Featured tasks' });
	await expect(featured.getByRole('article')).toHaveCount(3);
	await expect(featured.getByRole('article').first()).toContainText('383 systems');

	await featured.getByRole('link', { name: 'Archive Query Log 2025' }).click();
	await expect(page).toHaveURL(/\/tasks\/archive-query-log-2025$/);
});

test('right below the hero, the start page names what TIRA offers', async ({ page }) => {
	await page.goto('/');

	const offers = page.getByRole('region', { name: 'Evaluation as a Service for Shared Tasks' });
	await expect(offers.getByRole('heading', { level: 3 })).toHaveText([
		'Collaboration',
		'Reproducibility',
		'Blinded Experimentation',
		'Private Test Data'
	]);
	// The first section after the hero (on phones, the short intro comes in between).
	const following = await page
		.locator('section[aria-labelledby="hero-heading"]')
		.evaluate((hero) => {
			let next = hero.nextElementSibling;
			while (next && getComputedStyle(next).display === 'none') next = next.nextElementSibling;
			return next?.getAttribute('aria-labelledby');
		});
	expect(following).toBe('offers-heading');
});

test('the first step links to the event in a new tab', async ({ page }) => {
	await page.goto('/');
	const link = page.getByRole('link', { name: 'CLEF', exact: true });
	await expect(link).toHaveAttribute('href', 'https://clef2027.clef-initiative.eu');
	await expect(link).toHaveAttribute('target', '_blank');
	await expect(link.locator('..')).toContainText('(e.g., CLEF) that hosts');
});

// TODO: Enable again with the links of the steps (see HowItWorks.svelte).
// test('the steps link to where they are done and explained', async ({ page }) => {
// 	await page.goto('/');
// 	const steps = page.getByRole('region', { name: 'How a submission works' }).getByRole('listitem');
//
// 	const register = steps.filter({ hasText: 'Register to the Event' });
// 	await expect(register.getByRole('link', { name: 'How to register a team' })).toHaveAttribute(
// 		'href',
// 		'https://docs.tira.io/participants/participate.html#joining-a-task'
// 	);
// 	// Every step leads somewhere.
// 	await expect(steps).toHaveCount(4);
// 	for (const step of await steps.all()) await expect(step.getByRole('link').first()).toBeVisible();
//
// 	await register.getByRole('link', { name: 'Browse events' }).click();
// 	await expect(page).toHaveURL(/\/events$/);
// });

test('"How it works" jumps to the steps', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'How to submit' }).click();

	await expect(page).toHaveURL(/#how-a-submission-works$/);
	await expect(page.getByRole('heading', { name: 'How a submission works' })).toBeInViewport();
});

test('on a phone the start page explains more and fits the screen', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/');

	// Sections of the phone design only.
	await expect(page.getByText('TIRA helps to organize shared tasks')).toBeVisible();
	// Sections of the wide design only.
	await expect(page.getByRole('heading', { name: 'Jump back in' })).toBeHidden();
	await expect(page.getByRole('link', { name: 'How to submit' })).toBeHidden();
	// One set of numbers and one list of featured tasks for assistive technology.
	await expect(page.getByRole('list', { name: 'TIRA in numbers' })).toHaveCount(1);
	await expect(page.getByRole('region', { name: 'Featured tasks' })).toHaveCount(1);

	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(375);
});
