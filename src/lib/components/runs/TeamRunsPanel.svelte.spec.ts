import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { fakeRunService, teamRun } from './testing.ts';
import TeamRunsPanel from './TeamRunsPanel.svelte';

// The panel is rendered without an app around it, so the router is replaced.
const { router } = vi.hoisted(() => ({
	router: {
		goto: vi.fn(),
		page: { url: new URL('http://localhost/tasks/t/submissions'), state: {}, route: { id: null } }
	}
}));
vi.mock('$app/navigation', () => ({ goto: router.goto }));
vi.mock('$app/state', () => ({ page: router.page }));

const datasets = [{ id: 'test-2024', name: 'Test 2024' }];

async function show(
	service = fakeRunService(),
	props: { reviewer?: boolean; admin?: boolean } = {}
) {
	await render(TeamRunsPanel, {
		taskId: 'task-1',
		team: 'team-a',
		selection: { kind: 'software', softwareId: 's1' },
		service: async () => service,
		datasets,
		...props
	});
	return service;
}

describe('TeamRunsPanel.svelte', () => {
	it('lists the runs of the selection with dataset names and scores', async () => {
		const service = await show();

		const table = page.getByRole('table', { name: 'Runs' });
		await expect.element(table.getByText('Test 2024')).toBeVisible();
		await expect.element(table.getByText('0.500')).toBeVisible();
		expect(service.listTeamRuns).toHaveBeenCalledWith('task-1', 'team-a', {
			kind: 'software',
			softwareId: 's1'
		});
	});

	it('deletes a run only after it was confirmed', async () => {
		const service = await show();

		await page.getByRole('button', { name: 'Details of Test 2024' }).click();
		await page
			.getByRole('group', { name: /^More for run .* on Test 2024/ })
			.getByRole('button', { name: 'Delete run' })
			.click();
		const dialog = page.getByRole('dialog', { name: 'Delete run' });
		await expect.element(dialog.getByText(/cannot be undone/)).toBeVisible();
		expect(service.deleteRun).not.toHaveBeenCalled();

		await dialog.getByRole('button', { name: 'Delete run' }).click();
		await expect.element(dialog).not.toBeInTheDocument();
		expect(service.deleteRun).toHaveBeenCalledWith({
			team: 'team-a',
			datasetId: 'test-2024',
			runId: '2024-01-01-10-00-00'
		});
		expect(service.listTeamRuns).toHaveBeenCalledTimes(2);
	});

	it('does not offer to delete published runs', async () => {
		await show(fakeRunService({ measures: [], entries: [teamRun({ published: true })] }));

		await page.getByRole('button', { name: 'Details of Test 2024' }).click();
		const more = page.getByRole('group', { name: /^More for run / });
		await expect.element(more.getByRole('button', { name: 'Delete run' })).toBeDisabled();
		await expect.element(more.getByText(/Published runs cannot be deleted/)).toBeVisible();
	});

	it('lets TIRA admins publish a run and shows it as published', async () => {
		const service = await show(fakeRunService(), { reviewer: true, admin: true });

		await page.getByRole('button', { name: /^Publish run/ }).click();

		await expect.element(page.getByRole('button', { name: /^Unpublish run/ })).toBeVisible();
		expect(service.setPublished).toHaveBeenCalledWith(
			{ team: 'team-a', datasetId: 'test-2024', runId: '2024-01-01-10-00-00' },
			true
		);
	});

	it.each([{}, { reviewer: true }])(
		'does not offer to publish to those TIRA refuses (%o)',
		async (viewer) => {
			await show(undefined, viewer);

			await expect.element(page.getByRole('table', { name: 'Runs' })).toBeVisible();
			expect(page.getByRole('button', { name: /^Publish run/ }).query()).toBeNull();
		}
	);

	it('offers teams no selection to compare runs', async () => {
		await show();

		await expect.element(page.getByRole('table', { name: 'Runs' })).toBeVisible();
		expect(page.getByRole('checkbox').query()).toBeNull();
		expect(page.getByText('Select two runs to compare them').query()).toBeNull();
	});

	it('lets admins compare two selected runs', async () => {
		const service = fakeRunService({
			measures: [],
			entries: [teamRun({ runId: 'run-1' }), teamRun({ runId: 'run-2' })]
		});
		await show(service, { reviewer: true, admin: true });

		await expect.element(page.getByText('Select two runs to compare them')).toBeVisible();
		await page
			.getByRole('checkbox', { name: 'Select run run-1 on Test 2024', exact: false })
			.click();
		await page
			.getByRole('checkbox', { name: 'Select run run-2 on Test 2024', exact: false })
			.click();

		await expect
			.element(page.getByRole('link', { name: 'Compare selected' }))
			.toHaveAttribute('href', 'https://tira.example/diffir/task-1/10/run-1/run-2');
	});
});
