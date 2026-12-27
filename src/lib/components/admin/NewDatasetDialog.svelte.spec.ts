import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DATASET_TUTORIAL_DOCS_URL, DATASET_UPLOAD_DOCS_URL } from '#lib/links.ts';
import NewDatasetDialog from './NewDatasetDialog.svelte';

describe('NewDatasetDialog.svelte', () => {
	it('shows the commands for the task, with and without the dry run', async () => {
		await render(NewDatasetDialog, { taskId: 'spam', onclose: () => {} });

		const dialog = page.getByRole('dialog', { name: 'New dataset' });
		await expect.element(dialog.getByText(/--task spam --split train --dry-run$/)).toBeVisible();
		await expect.element(dialog.getByText(/--task spam --split train$/)).toBeVisible();
	});

	it('links to the documentation and the tutorial', async () => {
		await render(NewDatasetDialog, { taskId: 'spam', onclose: () => {} });

		await expect
			.element(page.getByRole('link', { name: 'Read the documentation' }))
			.toHaveAttribute('href', DATASET_UPLOAD_DOCS_URL);
		await expect
			.element(page.getByRole('link', { name: 'organizer tutorial' }))
			.toHaveAttribute('href', DATASET_TUTORIAL_DOCS_URL);
	});

	it('closes with its Done button', async () => {
		const onclose = vi.fn();
		await render(NewDatasetDialog, { taskId: 'spam', onclose });

		await page.getByRole('button', { name: 'Done' }).click();

		expect(onclose).toHaveBeenCalled();
	});
});
