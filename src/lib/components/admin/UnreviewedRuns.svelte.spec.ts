import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import { fakeRunService, teamRun } from '../runs/testing.ts';
import { ReviewQueue } from './review-queue.svelte.ts';
import UnreviewedRuns from './UnreviewedRuns.svelte';

async function show(service = fakeRunService(), onreview = vi.fn()) {
	const queue = new ReviewQueue('task-1', async () => service);
	await render(UnreviewedRuns, { runs: queue.of('test-2024'), datasetName: 'Test 2024', onreview });
	return { service, queue, onreview };
}

describe('UnreviewedRuns.svelte', () => {
	it("lists the dataset's runs to review and opens one", async () => {
		const service = fakeRunService();
		const run = teamRun({ approach: 'BM25', published: true });
		service.listUnreviewedRuns.mockResolvedValue([run]);
		const { onreview } = await show(service);

		const list = page.getByRole('list', { name: 'Runs to review on Test 2024' });
		await expect.element(list.getByRole('listitem')).toMatchTextContent(/team-a.*BM25/);
		await expect.element(list.getByText('Published')).toBeVisible();
		await list.getByRole('button', { name: 'Review' }).click();

		expect(service.listUnreviewedRuns).toHaveBeenCalledWith('task-1', 'test-2024');
		expect(onreview).toHaveBeenCalledWith(run);
	});

	it('says when nothing waits any more', async () => {
		await show();

		await expect.element(page.getByText(/No run of this dataset waits/)).toBeVisible();
	});

	it('reports a failure and loads again', async () => {
		const service = fakeRunService();
		service.listUnreviewedRuns
			.mockRejectedValueOnce(new DataSourceError('server', 'TIRA failed'))
			.mockResolvedValue([teamRun()]);
		await show(service);

		await expect.element(page.getByRole('alert')).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();

		await expect
			.element(page.getByRole('list', { name: 'Runs to review on Test 2024' }))
			.toBeVisible();
		expect(service.listUnreviewedRuns).toHaveBeenCalledTimes(2);
	});
});
