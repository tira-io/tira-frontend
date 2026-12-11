import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: "Author Diarization 2025" has a test dataset with eight runs and micro/macro measures.
const TASK = '/tasks/author-diarization-2025';
const TEST_DATASET = 'author-diarization-2025-test-20250311-test';
const EMBED = `/embed${TASK}/compare/${TEST_DATASET}`;

test('an embedded chart is only the chart and a TIRA mark that opens the comparison', async ({
	page
}) => {
	await page.goto(EMBED);

	await expect(page.getByRole('img', { name: /Bar chart of 6 measures/ })).toBeVisible();
	// No header, footer or anything else of the app.
	await expect(page.getByRole('banner')).toHaveCount(0);
	await expect(page.getByRole('contentinfo')).toHaveCount(0);
	await expect(page.getByRole('button')).toHaveCount(0);

	const mark = page.getByRole('link', { name: /TIRA/ });
	await expect(mark).toHaveAttribute('target', '_blank');
	await expect(mark).toHaveAttribute(
		'href',
		new RegExp(`^http://[^/]+${TASK}/compare/${TEST_DATASET}\\?systems=`)
	);
	await expect(mark).toContainText('Author Diarization 2025');
});

test('an embedded chart shows the chart named in its address', async ({ page }) => {
	await page.goto(`${EMBED}?chart=precision-recall&family=macro`);
	await expect(page.getByRole('img', { name: /Scatter plot of macro-precision/ })).toBeVisible();

	// Unknown values fall back to the bar chart.
	await page.goto(`${EMBED}?chart=%3Cscript%3E`);
	await expect(page.getByRole('img', { name: /Bar chart/ })).toBeVisible();
});

test('the compare view gives the code that embeds its chart elsewhere', async ({
	page,
	context,
	baseURL
}) => {
	await page.goto(`${TASK}/compare/${TEST_DATASET}`);
	await page.getByText('Precision vs recall').click();
	await page.getByText('Macro', { exact: true }).click();

	await page.getByRole('button', { name: 'Embed' }).click();
	const code = await page.getByRole('textbox', { name: 'HTML code' }).inputValue();
	const src = /src="([^"]+)"/.exec(code)?.[1].replaceAll('&amp;', '&');
	expect(src).toMatch(
		new RegExp(`^${baseURL}${EMBED}\\?systems=.+&chart=precision-recall&family=macro$`)
	);
	expect(code).toContain('sandbox="allow-scripts allow-same-origin');

	// The code works on another page and shows the same chart. A new, blank page: TIRA's own
	// pages may not contain frames (`frame-src 'none'`).
	const other = await context.newPage();
	await other.setContent(`<!doctype html><body>${code}</body>`);
	const frame = other.frameLocator('iframe');
	await expect(frame.getByRole('img', { name: /Scatter plot of macro-precision/ })).toBeVisible();
});

test('other pages refuse to be shown inside a frame', async ({ page, baseURL }) => {
	await page.setContent(`<!doctype html><iframe src="${baseURL}${TASK}"></iframe>`);
	const frame = page.frameLocator('iframe');
	await expect(frame.getByText('TIRA cannot be shown inside another page.')).toBeVisible();
	await expect(frame.getByRole('link', { name: 'Open this page on TIRA' })).toHaveAttribute(
		'target',
		'_blank'
	);
	await expect(frame.getByRole('banner')).toHaveCount(0);
});
