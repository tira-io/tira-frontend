import { expect, test } from '#lib/testing/e2e.ts';

// Mock data: the signed-in user organizes the tasks of "touche" (Argument Retrieval) and is in the
// team "demo-team". The demo keeps changes in memory, so each test starts from the mock data again.
const TOUCHE = '/tasks/argument-retrieval-2025';
const TOUCHE_LEADERBOARD = `${TOUCHE}/evaluations/argument-retrieval-2025-20250822-training`;
const OTHER_LEADERBOARD =
	'/tasks/author-diarization-2025/evaluations/author-diarization-2025-20260901-training';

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

test('a team deletes its unpublished runs, but not the published ones', async ({ page }) => {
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

	// Deleting is among the further actions in the run's details.
	const more = runs.getByRole('group', { name: /^More for run / });
	const detailsOf = (state: 'Published' | 'Not published') =>
		runs
			.locator('tbody tr')
			.filter({ has: page.getByText(state, { exact: true }) })
			.first()
			.getByRole('button', { name: /^Details of / });

	const published = detailsOf('Published');
	await published.click();
	await expect(more.getByRole('button', { name: 'Delete run' })).toBeDisabled();
	await expect(more).toContainText(
		'Published runs cannot be deleted. Ask the TIRA admins to unpublish it first.'
	);
	await published.click();
	await expect(more).toHaveCount(0);

	await detailsOf('Not published').click();
	await more.getByRole('button', { name: 'Delete run' }).click();
	const confirm = page.getByRole('dialog', { name: 'Delete run' });
	await expect(confirm).toContainText('cannot be undone');
	await confirm.getByRole('button', { name: 'Delete run' }).click();
	await expect(page.getByText('Run deleted')).toBeVisible();
	await expect(more).toHaveCount(0);
});

test('publishing runs is left to the TIRA admins', async ({ page }) => {
	// The demo user organizes the first task and is only in a team on the second one.
	for (const task of [TOUCHE, '/tasks/author-diarization-2025']) {
		await page.goto(`${task}/submissions`);
		const runs = page.getByRole('table', { name: 'Runs' }).first();
		await expect(
			runs.getByRole('button', { name: /^(Inspect|Review) run / }).first()
		).toBeVisible();
		await expect(runs.getByRole('button', { name: /^(Un)?[Pp]ublish run / })).toHaveCount(0);
	}
});
