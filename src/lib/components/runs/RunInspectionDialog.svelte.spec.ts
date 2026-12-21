import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { fakeRunService, inspection } from './testing.ts';
import RunInspectionDialog from './RunInspectionDialog.svelte';

const run = { team: 'team-a', datasetId: 'test-2024', runId: 'run-1' };

async function show(
	service = fakeRunService(),
	props: { reviewer?: boolean; admin?: boolean } = {}
) {
	const handlers = { onclose: vi.fn(), onchange: vi.fn() };
	await render(RunInspectionDialog, { run, service: async () => service, ...handlers, ...props });
	return { service, ...handlers };
}

describe('RunInspectionDialog.svelte', () => {
	it('shows what the run wrote, and says when output is hidden', async () => {
		const service = fakeRunService();
		service.inspectRun.mockResolvedValue({ ...inspection, stdout: undefined });
		await show(service);

		const dialog = page.getByRole('dialog', { name: 'Run run-1' });
		await expect.element(dialog.getByText('└── run.txt', { exact: false })).toBeVisible();
		await dialog.getByText('Output', { exact: true }).click();
		await expect.element(dialog.getByText(/Hidden: the run's output/)).toBeVisible();
		await dialog.getByText('Errors', { exact: true }).click();
		await expect.element(dialog.getByText('Empty.')).toBeVisible();
	});

	it('shows teams the review without the form', async () => {
		await show();

		await expect.element(page.getByText('Not reviewed yet')).toBeVisible();
		expect(page.getByRole('button', { name: 'Save review' }).query()).toBeNull();
	});

	it('refuses a review that says "No errors" and flags an error', async () => {
		const { service } = await show(undefined, { reviewer: true });

		await page.getByRole('checkbox', { name: /Output error/ }).click();
		await page.getByRole('button', { name: 'Save review' }).click();

		await expect.element(page.getByRole('alert')).toHaveTextContent(/cannot have "No errors"/);
		expect(service.saveReview).not.toHaveBeenCalled();
	});

	it('saves the review and tells the owner the new state', async () => {
		const { service, onchange } = await show(undefined, { reviewer: true });

		await page.getByRole('checkbox', { name: 'No errors' }).click();
		await page.getByRole('checkbox', { name: 'Software error' }).click();
		await page.getByRole('textbox', { name: 'Comment' }).fill('Crashes on topic 3');
		await expect.element(page.getByText(/Saving marks the run as/)).toHaveTextContent(/Invalid/);
		await page.getByRole('button', { name: 'Save review' }).click();

		await expect.poll(() => onchange.mock.calls.length).toBe(1);
		expect(service.saveReview).toHaveBeenCalledWith(run, {
			noErrors: false,
			outputError: false,
			softwareError: true,
			comment: 'Crashes on topic 3'
		});
		expect(onchange.mock.calls[0][0]).toMatchObject({
			state: 'invalid',
			otherErrors: true,
			comment: 'Crashes on topic 3'
		});
	});

	it('lets admins hide the output from the team', async () => {
		const { service } = await show(undefined, { reviewer: true, admin: true });

		await page.getByRole('button', { name: 'Hide output from the team' }).click();

		await expect
			.element(page.getByRole('button', { name: 'Show output to the team' }))
			.toBeVisible();
		expect(service.setBlinded).toHaveBeenCalledWith(run, true);
	});
});
