import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { fakeRunService } from './testing.ts';
import RunDetailsDialog from './RunDetailsDialog.svelte';

async function show(service = fakeRunService()) {
	await render(RunDetailsDialog, {
		taskId: 'task-1',
		run: { team: 'team-a', runId: 'run-1' },
		service: async () => service,
		onclose: vi.fn()
	});
	return service;
}

describe('RunDetailsDialog.svelte', () => {
	it('shows the commands to reproduce the run and its citation', async () => {
		const service = fakeRunService();
		service.getRunDetails.mockResolvedValue({
			description: 'BM25 baseline',
			commands: [{ id: 'docker', command: 'docker run tira/bm25' }],
			bibtex: '@inproceedings{bm25}'
		});
		await show(service);

		const dialog = page.getByRole('dialog', { name: 'How to reproduce run run-1' });
		await expect.element(dialog.getByRole('heading', { name: 'Run with Docker' })).toBeVisible();
		await expect.element(dialog.getByText('docker run tira/bm25')).toBeVisible();
		await expect
			.element(dialog.getByRole('button', { name: 'Copy command: Run with Docker' }))
			.toBeVisible();
		await expect.element(dialog.getByText('@inproceedings{bm25}')).toBeVisible();
		expect(service.getRunDetails).toHaveBeenCalledWith('task-1', {
			team: 'team-a',
			runId: 'run-1'
		});
	});

	it('says when the details are not available to the viewer', async () => {
		await show();

		await expect.element(page.getByText(/not available to you/)).toBeVisible();
	});
});
