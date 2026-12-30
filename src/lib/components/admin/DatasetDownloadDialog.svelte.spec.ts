import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import DatasetDownloadDialog from './DatasetDownloadDialog.svelte';

describe('DatasetDownloadDialog.svelte', () => {
	it('shows the commands that download the inputs and the truth of the dataset', async () => {
		await render(DatasetDownloadDialog, { datasetId: 'spam-20240101-test', onclose: () => {} });

		const dialog = page.getByRole('dialog', { name: 'Download spam-20240101-test' });
		await expect
			.element(dialog.getByText(/^tira-cli download --dataset spam-20240101-test$/))
			.toBeVisible();
		await expect
			.element(dialog.getByText(/^tira-cli download --dataset spam-20240101-test --truths$/))
			.toBeVisible();
		await expect
			.element(dialog.getByRole('link', { name: 'tira-cli login' }))
			.toHaveAttribute('href', '/api-keys');
	});
});
