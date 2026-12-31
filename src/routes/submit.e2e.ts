import { expect, test } from '#lib/testing/e2e.ts';
import type { Page } from '@playwright/test';

// Mock data: the demo user submits as "demo-team". The demo keeps uploads in memory, without reading
// the files, so each test starts from the mock data again.
const RUN = { name: 'run.txt', mimeType: 'text/plain', buffer: Buffer.from('q1 0 d1 1 0.9 bm25') };

async function openWizard(page: Page, task: string) {
	await page.goto(`/tasks/${task}`);
	await page.getByRole('button', { name: 'Submit' }).click();
	const wizard = page.getByRole('dialog');
	return { wizard, next: () => wizard.getByRole('button', { name: 'Next' }).click() };
}

test('a run is uploaded for a new approach and listed under Submissions', async ({ page }) => {
	const task = 'author-diarization-2025';
	const { wizard, next } = await openWizard(page, task);
	await wizard.getByRole('radio', { name: /^Run upload/ }).click();
	await next();
	await wizard.getByRole('radio', { name: /Via the web UI/ }).click();
	await next();
	await wizard.getByRole('switch', { name: /new approach/ }).click();
	await wizard.getByRole('textbox', { name: 'Name of the approach' }).fill('BM25 tuned');
	await next();
	const dataset = wizard.getByRole('combobox', { name: 'Dataset' });
	await dataset.selectOption({ index: 1 });

	// The backend refuses an empty file; the wizard then stays open for another one.
	const file = wizard.locator('input[type="file"]');
	const upload = wizard.getByRole('button', { name: 'Upload run', exact: true });
	await file.setInputFiles({ ...RUN, buffer: Buffer.from('') });
	await upload.click();
	await expect(wizard.getByRole('alert')).toContainText('TIRA did not accept the run.');
	await file.setInputFiles(RUN);
	await upload.click();

	await expect(wizard).toBeHidden();
	await expect(page.getByText('Run uploaded')).toBeVisible();

	await page.getByRole('link', { name: 'Submissions' }).click();
	await page.getByRole('link', { name: /^Run uploads/ }).click();
	await page
		.getByRole('navigation', { name: 'Your upload groups' })
		.getByRole('link', { name: 'BM25 tuned' })
		.click();
	const runs = page.getByRole('table', { name: 'Runs' });
	await expect(runs.locator('tbody tr')).toHaveCount(1);
});

test('an uploaded run appears at once on the open Submissions page', async ({ page }) => {
	// This task accepts code and runs that are described one by one.
	const task = 'style-change-detection-2025';
	await page.goto(`/tasks/${task}/submissions/demo-team/uploads`);
	await expect(
		page.getByRole('heading', { name: 'default upload', level: 3, exact: true })
	).toBeVisible();
	const sections = page.getByRole('navigation', { name: 'Submission sections' });
	await expect(sections.getByRole('link', { name: /^Run uploads/ })).toBeVisible();

	await page.getByRole('button', { name: 'Submit' }).click();
	const wizard = page.getByRole('dialog');
	const next = () => wizard.getByRole('button', { name: 'Next' }).click();
	await expect(wizard.getByRole('radio', { name: /^Docker image/ })).toHaveCount(0);
	await wizard.getByRole('radio', { name: /^Run upload/ }).click();
	await next();
	await wizard.getByRole('radio', { name: /Via the web UI/ }).click();
	await next();
	await wizard.getByRole('textbox', { name: 'Name of your run' }).fill('bm25-tuned');
	await wizard.getByRole('textbox', { name: 'Description' }).fill('BM25 with tuned parameters');
	await next();
	await wizard.getByRole('combobox', { name: 'Dataset' }).selectOption({ index: 1 });
	await wizard.locator('input[type="file"]').setInputFiles(RUN);
	await wizard.getByRole('button', { name: 'Upload run', exact: true }).click();

	await expect(wizard).toBeHidden();
	await expect(
		page
			.getByRole('navigation', { name: 'Your upload groups' })
			.getByRole('link', { name: 'bm25-tuned' })
	).toBeVisible();
});

test('a task asks for its own fields, on the website only', async ({ page }) => {
	const { wizard, next } = await openWizard(page, 'query-segmentation-2025');
	// Runs are the only thing the task accepts, so they are chosen already.
	await expect(wizard.getByRole('radio')).toHaveCount(1);
	await next();

	await expect(wizard.getByRole('heading', { name: 'Describe your run' })).toBeVisible();
	await wizard.getByRole('textbox', { name: 'Run ID' }).fill('ab');
	await expect(wizard.getByText('"Run ID" must have 3 to 19 characters.').first()).toBeVisible();
	await wizard.getByRole('textbox', { name: 'Run ID' }).fill('segments-1');
	await wizard.getByRole('combobox', { name: 'Priority' }).selectOption('5 (Medium)');
	await wizard.getByRole('textbox', { name: 'Description' }).fill('Segments with a CRF');
	await next();
	await wizard.getByRole('combobox', { name: 'Dataset' }).selectOption({ index: 1 });
	await wizard.locator('input[type="file"]').setInputFiles(RUN);
	await wizard.getByRole('button', { name: 'Upload run', exact: true }).click();
	await expect(page.getByText('Run uploaded')).toBeVisible();

	// The Submissions view opens with the uploads, because the task accepts nothing else.
	await page.getByRole('link', { name: 'Submissions' }).click();
	await expect(page).toHaveURL(/\/submissions\/demo-team\/uploads$/);
	await page
		.getByRole('navigation', { name: 'Your upload groups' })
		.getByRole('link', { name: 'segments-1' })
		.click();
	await expect(page.getByText('Segments with a CRF')).toBeVisible();
});
