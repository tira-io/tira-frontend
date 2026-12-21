import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: the signed-in user organizes the tasks of "touche" (Argument Retrieval) and is in the
// team "demo-team". The demo keeps changes in memory, so each test starts from the mock data again.
const TOUCHE = '/tasks/argument-retrieval-2025';
const TOUCHE_LEADERBOARD = `${TOUCHE}/leaderboard/argument-retrieval-2025-20250822-training`;
const OTHER_LEADERBOARD =
	'/tasks/author-diarization-2025/leaderboard/author-diarization-2025-20260901-training';

test('organizers review a run from the leaderboard', async ({ page }) => {
	await page.goto(TOUCHE_LEADERBOARD);
	await page.getByRole('button', { name: 'Details of webis-touche' }).first().click();
	await page.getByRole('button', { name: 'Review run' }).click();

	const dialog = page.getByRole('dialog', { name: /^Run / });
	await expect(dialog.getByRole('heading', { name: 'Review' })).toBeVisible();
	await dialog.getByRole('checkbox', { name: /Output error/ }).check();
	await dialog.getByRole('button', { name: 'Save review' }).click();
	await expect(dialog.getByRole('alert')).toContainText('cannot have "No errors"');

	await dialog.getByRole('checkbox', { name: 'No errors' }).uncheck();
	await dialog.getByRole('textbox', { name: 'Comment' }).fill('run.txt is missing');
	await dialog.getByRole('button', { name: 'Save review' }).click();
	await expect(dialog.getByRole('definition').filter({ hasText: 'Invalid' })).toBeVisible();
});

test('organizers review the runs that wait for it from the Reviews section', async ({ page }) => {
	await page.goto(`${TOUCHE}/admin/reviews`);
	const table = page.getByRole('table', { name: 'Datasets with runs to review' });
	// The dataset with the most runs to review comes first: 6 of its 8 runs.
	const first = table.locator('tbody tr').first();
	await expect(first).toContainText('6');

	await first.getByRole('button', { name: /^Details of / }).click();
	const runs = page.getByRole('list', { name: /^Runs to review on / });
	await expect(runs.getByRole('listitem')).toHaveCount(6);
	await runs.getByRole('listitem').first().getByRole('button', { name: 'Review' }).click();

	const dialog = page.getByRole('dialog', { name: /^Run / });
	await expect(dialog.getByRole('heading', { name: 'Review' })).toBeVisible();
	await dialog.getByRole('button', { name: 'Save review' }).click();
	await expect(dialog.getByRole('definition').filter({ hasText: 'Valid' })).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();

	await expect(runs.getByRole('listitem')).toHaveCount(5);
	await expect(table.locator('tbody tr').first()).toContainText('5');
});

test('everyone sees how to reproduce a run, but only organizers review it', async ({ page }) => {
	await page.goto(OTHER_LEADERBOARD);
	await page.getByRole('button', { name: 'Details of samrad17' }).first().click();

	await expect(page.getByRole('button', { name: 'Review run' })).toHaveCount(0);
	await page.getByRole('button', { name: 'How to reproduce' }).click();
	const dialog = page.getByRole('dialog', { name: /^How to reproduce run / });
	await expect(dialog).toBeVisible();
	await expect(
		dialog.getByText(/Run with the TIRA client|no command to reproduce|not available to you/)
	).toBeVisible();
});

test('reviewers in a team publish its runs, which then cannot be deleted', async ({ page }) => {
	await page.goto(`${TOUCHE}/submissions`);
	const runs = page.getByRole('table', { name: 'Runs' }).first();
	await expect(runs.locator('tbody tr').first()).toBeVisible();

	// Inspect the first run.
	await runs
		.getByRole('button', { name: /^(Inspect|Review) run / })
		.first()
		.click();
	const inspection = page.getByRole('dialog', { name: /^Run / });
	await expect(inspection.getByRole('heading', { name: 'What the run wrote' })).toBeVisible();
	await inspection.getByRole('button', { name: 'Close' }).click();

	// A run that is not published can be published, and then not deleted.
	const publish = runs.getByRole('button', { name: /^Publish run / }).first();
	const name = (await publish.getAttribute('aria-label'))!.replace(/^Publish /, '');
	await publish.click();
	await expect(page.getByText('Run published')).toBeVisible();
	// Deleting is among the further actions in the run's details.
	const dataset = name.slice(name.indexOf(' on ') + 4);
	await runs.getByRole('button', { name: `Details of ${dataset}` }).click();
	const more = runs.getByRole('group', { name: `More for ${name}` });
	await expect(more.getByRole('button', { name: 'Delete run' })).toBeDisabled();
	await expect(more).toContainText('Published runs cannot be deleted. Unpublish the run first.');

	// Unpublished again, it can be deleted after a confirmation.
	await runs.getByRole('button', { name: `Unpublish ${name}` }).click();
	await more.getByRole('button', { name: 'Delete run' }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete run' });
	await expect(confirm).toContainText('cannot be undone');
	await confirm.getByRole('button', { name: 'Delete run' }).click();
	await expect(page.getByText('Run deleted')).toBeVisible();
	await expect(more).toHaveCount(0);
});

test('a team does not publish its own runs; the organizers do', async ({ page }) => {
	// The demo user is in a team on this task, but does not organize it.
	await page.goto('/tasks/author-diarization-2025/submissions');
	const runs = page.getByRole('table', { name: 'Runs' }).first();
	await expect(runs.locator('tbody tr').first()).toBeVisible();

	await expect(runs.getByRole('button', { name: /^Inspect run / }).first()).toBeVisible();
	await expect(runs.getByRole('button', { name: /^(Un)?[Pp]ublish run / })).toHaveCount(0);
});
