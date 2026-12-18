import type { Locator } from '@playwright/test';
import { expect, test } from '#lib/testing/e2e.ts';

// data/: 41 events. "PAN @ CLEF 2025" has 96 papers: 2 overview papers and 94 citing ones; none
// of its tasks is in the mock data. "Touché @ CLEF 2025" has 32 papers: 1 overview paper, 9 of
// participants and 22 citing ones; its task "Advertisement in Retrieval-Augmented Generation 2025"
// is in the mock data.
const EVENT = '/events/pan-clef-2025';
const TOUCHE = '/events/touche-clef-2025';
const TOUCHE_TASK = '/tasks/advertisement-in-retrieval-augmented-generation-2025';

test('the navigation leads to the events, and the matrix to an edition', async ({ page }) => {
	await page.goto('/tasks');
	await page
		.getByRole('navigation', { name: 'Main' })
		.getByRole('link', { name: 'Events' })
		.click();

	await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
	await page.getByRole('link', { name: 'PAN @ CLEF 2025, Madrid: 2 overview papers' }).click();

	await expect(page).toHaveURL(EVENT);
	await expect(page.getByRole('heading', { level: 1, name: 'PAN @ CLEF 2025' })).toBeVisible();
	await expect(
		page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem')
	).toHaveText(['TIRA', 'Events', 'PAN @ CLEF 2025']);
});

test('the table of events starts short and can show all', async ({ page }) => {
	await page.goto('/events');

	const rows = page.getByRole('region', { name: 'All events' }).locator('tbody tr');
	await expect(rows).toHaveCount(20);
	await expect(rows.first()).toContainText('PAN @ CLEF 2026');
	await page.getByRole('button', { name: 'Show all' }).click();
	await expect(rows).toHaveCount(41);
});

test('an event shows its facts and papers', async ({ page }) => {
	await page.goto(EVENT);

	const facts = page.getByRole('list', { name: 'Key figures' });
	await expect(facts).toContainText('Sep 9–12, 2025');
	await expect(facts).toContainText('Madrid, Spain');

	const papers = page.getByRole('region', { name: 'Papers' });
	await expect(papers.locator('tbody tr')).toHaveCount(9);
	await papers.getByText('Overview 2').click();
	await expect(papers.locator('tbody tr')).toHaveCount(2);

	// Another edition shows all of its papers again.
	await page
		.getByRole('navigation', { name: 'PAN editions' })
		.getByRole('link', { name: '2026' })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'PAN @ CLEF 2026' })).toBeVisible();
	await expect(papers.getByRole('radio', { name: /^All/ })).toBeChecked();
});

test('an event shows its logo, served with the app', async ({ page }) => {
	await page.goto(EVENT);

	const logo = page.locator('header .logo img');
	await expect(logo).toHaveAttribute('src', /^\/_app\/immutable\/assets\/logo-clef25\./);
	await expect(logo).toHaveAttribute('alt', '');
	await expect
		.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
		.toBeGreaterThan(0);
});

test('an event leads to its tasks, and a task back to its event', async ({ page }) => {
	await page.goto(TOUCHE);

	// Of its three tasks, the data source knows one.
	const tasks = page.getByRole('region', { name: 'Tasks on TIRA' });
	await expect(tasks.getByRole('link')).toHaveCount(1);
	await tasks
		.getByRole('link', { name: 'Advertisement in Retrieval-Augmented Generation 2025' })
		.click();
	await expect(page).toHaveURL(TOUCHE_TASK);

	await page
		.getByRole('list', { name: 'Key figures' })
		.getByRole('link', { name: 'Touché @ CLEF 2025' })
		.click();
	await expect(page).toHaveURL(TOUCHE);
});

test('an event without known tasks has no task section', async ({ page }) => {
	await page.goto(EVENT);
	await expect(page.getByRole('region', { name: 'Papers' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Tasks on TIRA' })).toHaveCount(0);
});

test('the editions are in order of time', async ({ page }) => {
	await page.goto(EVENT);

	const years = page.getByRole('navigation', { name: 'PAN editions' }).getByRole('link');
	await expect(years.first()).toHaveText('2013');
	await expect(years.last()).toHaveText('2026');
});

test('a page grows beyond the usual width only as far as its table needs', async ({ page }) => {
	await page.setViewportSize({ width: 2400, height: 1000 });
	const table = page.locator('table').last();
	const widthOf = async (locator: Locator) => (await locator.boundingBox())?.width ?? 0;

	await page.goto('/events');
	await expect(table).toBeVisible();
	expect(await widthOf(table)).toBeLessThanOrEqual(1280);

	// The long title of the overview paper fits on one line, and the buttons end with the table.
	await page.goto(EVENT);
	const title = table.getByRole('link', { name: /^Overview of PAN 2025/ });
	await expect(title).toBeVisible();
	expect((await title.boundingBox())?.height).toBeLessThan(30);
	const width = await widthOf(table);
	expect(width).toBeGreaterThan(1280);
	// …but not to the whole width of the page.
	const room = await table.evaluate((element) => {
		const container = element.closest('.container')!;
		const { paddingLeft, paddingRight } = getComputedStyle(container);
		return container.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
	});
	expect(width).toBeLessThan(room - 100);
	const endOf = async (locator: Locator) => {
		const box = await locator.boundingBox();
		return box ? box.x + box.width : 0;
	};
	const website = page.getByRole('link', { name: 'Event website' });
	expect(Math.abs((await endOf(website)) - (await endOf(table)))).toBeLessThan(3);

	// Fewer, shorter rows do not make it narrower again.
	await page.getByText('Citing 94').click();
	await expect(title).toBeHidden();
	expect(await widthOf(table)).toBeCloseTo(width, 0);
});

test('an unknown event is not found', async ({ page }) => {
	await page.goto('/events/unknown');
	await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
});

test('the papers of an event lead to the catalog, which can be filtered further', async ({
	page
}) => {
	await page.goto(TOUCHE);
	await page.getByRole('link', { name: 'Show all in Publications' }).click();

	const rows = page.locator('tbody tr');
	await expect(page.getByRole('heading', { level: 1, name: 'Publications' })).toBeVisible();
	await expect(page.getByText('1–25 of 32')).toBeVisible();

	await page.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByText('26–32 of 32')).toBeVisible();
	await expect(rows).toHaveCount(7);

	// Values of one group are alternatives, and the filters start at the first page.
	await page.getByRole('checkbox', { name: 'Overview paper' }).check();
	await expect(rows).toHaveCount(1);
	await page.getByRole('checkbox', { name: 'Participant paper' }).check();
	await expect(rows).toHaveCount(10);

	await page.goBack();
	await expect(rows).toHaveCount(1);
	await expect(page.getByRole('checkbox', { name: 'Participant paper' })).not.toBeChecked();
});

test('the catalog can be sorted', async ({ page }) => {
	await page.goto('/events/publications');

	const first = page.locator('tbody tr').first();
	await expect(first).toContainText('2026');
	await page.getByRole('combobox', { name: 'Sort' }).selectOption('Oldest first');
	await expect(first).toContainText('2012');
});

test('a task shows the papers of its event', async ({ page }) => {
	await page.goto(TOUCHE_TASK);
	await page
		.getByRole('navigation', { name: 'Task views' })
		.getByRole('link', { name: 'Papers 32' })
		.click();

	await expect(page).toHaveURL(`${TOUCHE_TASK}/papers`);
	await expect(page.getByText('linked to this task through its event')).toContainText(
		'Touché @ CLEF 2025, Sep 9–12, 2025 in Madrid.'
	);
	const citing = page.getByRole('region', { name: 'Citing papers' });
	await expect(citing).toContainText('22 papers cite the overview papers');
	await expect(citing.locator('tbody tr')).toHaveCount(5);
});

test('a task without an event has no papers tab', async ({ page }) => {
	await page.goto('/tasks/clickbait-spoiling-2025');

	const views = page.getByRole('navigation', { name: 'Task views' });
	await expect(views.getByRole('link', { name: 'Leaderboard' })).toBeVisible();
	await expect(views.getByRole('link', { name: 'Papers' })).toHaveCount(0);
});

test('on phones, the pages about events fit the screen', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });

	for (const path of ['/events', EVENT, '/events/publications', `${TOUCHE_TASK}/papers`]) {
		await page.goto(path);
		await expect(page.locator('.card').first()).toBeVisible();
		const overflow = await page.evaluate(() => {
			const { scrollWidth, clientWidth } = document.documentElement;
			return scrollWidth - clientWidth;
		});
		expect(overflow, path).toBeLessThanOrEqual(0);
	}
});
