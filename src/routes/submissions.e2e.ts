import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: the signed-in user is in the team "demo-team". The demo makes up the team's software
// ("baseline") and upload group ("default upload") and keeps changes in memory, so each test
// starts from the mock data again.
const TASK = '/tasks/advertisement-in-retrieval-augmented-generation-2023';
const SUBMISSIONS = `${TASK}/submissions`;

const sections = (page: import('@playwright/test').Page) =>
	page.getByRole('navigation', { name: 'Submission sections' });

test('team members open their submissions from the task', async ({ page }) => {
	await page.goto(TASK);
	await page
		.getByRole('navigation', { name: 'Task views' })
		.getByRole('link', { name: 'Submissions' })
		.click();

	await expect(page).toHaveURL(SUBMISSIONS);
	await expect(page.getByRole('heading', { name: 'Docker software', level: 2 })).toBeVisible();
	await expect(sections(page).getByRole('link')).toHaveText([
		/Docker software \d+/,
		/Code \d+/,
		/Run uploads \d+/,
		/Jobs \d+/
	]);
	await expect(
		page.getByRole('heading', { name: 'baseline', level: 3, exact: true })
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Runs of baseline' })).toBeVisible();
});

test('running a software starts a job that can be stopped', async ({ page }) => {
	await page.goto(SUBMISSIONS);
	await page.getByRole('article').getByRole('button', { name: 'Run', exact: true }).click();

	const dialog = page.getByRole('dialog', { name: 'Run baseline' });
	await dialog.getByRole('button', { name: 'Run', exact: true }).click();
	await expect(dialog.getByText('Choose the dataset to run your software on.')).toBeVisible();
	await dialog.getByRole('combobox', { name: 'Dataset' }).selectOption({ index: 1 });
	await dialog.getByRole('button', { name: 'Run', exact: true }).click();

	await expect(dialog).toBeHidden();
	await expect(page.getByText('Run started')).toBeVisible();
	await sections(page).getByRole('link', { name: /Jobs/ }).click();
	const jobs = page.getByRole('table', { name: 'Your jobs' });
	await expect(jobs.locator('tbody tr')).toHaveCount(1);
	await expect(jobs.getByText('baseline')).toBeVisible();

	await page.getByRole('button', { name: 'Stop baseline' }).click();
	await page
		.getByRole('dialog', { name: 'Stop job' })
		.getByRole('button', { name: 'Stop job' })
		.click();
	await expect(page.getByText('Job stopped')).toBeVisible();
	await expect(page.getByText(/^No jobs are running\./)).toBeVisible();
});

test('the registry login is only shown on request', async ({ page }) => {
	await page.goto(SUBMISSIONS);
	await expect(page.getByRole('heading', { name: 'Registry' })).toBeVisible();
	await expect(page.getByText('demo-registry-password-demo-team')).toHaveCount(0);

	await page.getByRole('button', { name: 'Show credentials' }).click();
	await expect(page.getByText('demo-registry-password-demo-team', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Hide credentials' }).click();
	await expect(page.getByText('demo-registry-password-demo-team')).toHaveCount(0);
});

test('software is added from a pushed image, selected, and deleted again', async ({ page }) => {
	await page.goto(SUBMISSIONS);
	await page.getByRole('button', { name: 'Add software' }).click();

	const dialog = page.getByRole('dialog', { name: 'Add Docker software' });
	await dialog.getByRole('combobox', { name: 'Docker image' }).selectOption({ index: 1 });
	await dialog
		.getByRole('textbox', { name: 'Command' })
		.fill('/run.sh $inputDataset $outputDir --v2');
	await dialog.getByRole('button', { name: 'Add software' }).click();

	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/\?software=/);
	await expect(page.getByText('/run.sh $inputDataset $outputDir --v2')).toBeVisible();
	const list = page.getByRole('navigation', { name: 'Your Docker software' });
	await expect(list.getByRole('link')).toHaveCount(2);

	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete software' });
	await expect(confirm).toContainText('all its runs and their evaluations');
	await confirm.getByRole('button', { name: 'Delete software' }).click();
	await expect(page.getByText('Software deleted')).toBeVisible();
	await expect(list.getByRole('link')).toHaveCount(1);
});

test('upload groups are described and deleted', async ({ page }) => {
	await page.goto(`${SUBMISSIONS}/uploads`);
	await expect(
		page.getByRole('heading', { name: 'default upload', level: 3, exact: true })
	).toBeVisible();

	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit default upload' });
	await dialog.getByRole('textbox', { name: 'Name' }).fill('BM25 uploads');
	await dialog.getByRole('textbox', { name: 'Paper' }).fill('not a link');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog.getByText('Enter a link that starts with https://.')).toBeVisible();
	await dialog.getByRole('textbox', { name: 'Paper' }).fill('https://aclanthology.org/demo');
	await dialog.getByRole('button', { name: 'Save' }).click();

	await expect(dialog).toBeHidden();
	await expect(
		page.getByRole('heading', { name: 'BM25 uploads', level: 3, exact: true })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'https://aclanthology.org/demo' })).toBeVisible();

	await page.getByRole('button', { name: 'Delete', exact: true }).click();
	await page
		.getByRole('dialog', { name: 'Delete upload group' })
		.getByRole('button', { name: 'Delete group' })
		.click();
	await expect(page.getByText('Your team has not uploaded runs to this task yet.')).toBeVisible();
});

test('the code repository is created from the Code section', async ({ page }) => {
	await page.goto(`${SUBMISSIONS}/code`);
	await page.getByRole('button', { name: 'Create repository' }).click();
	await expect(
		page.getByText('Enter the GitHub account or organization that owns the repository.')
	).toBeVisible();

	await page.getByRole('textbox', { name: 'GitHub account or organization' }).fill('demo-org');
	await page.getByRole('button', { name: 'Create repository' }).click();
	await expect(page.getByRole('link', { name: 'Open repository' })).toHaveAttribute(
		'href',
		/^https:\/\/github\.com\//
	);
});

test('guests are asked to sign in', async ({ page }) => {
	await page.goto(TASK);
	await page.getByRole('button', { name: /^Account menu/ }).click();
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

	await page.goto(SUBMISSIONS);
	await expect(
		page.getByRole('heading', { level: 2, name: /Sign in to see your submissions/ })
	).toBeVisible();
});
