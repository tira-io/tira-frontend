import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import type { UploadGroupDetails } from '#lib/data/model.ts';
import UploadGroupCard from './UploadGroupCard.svelte';

/** What the legacy list knows of a group. */
const listed: UploadGroupDetails = { id: '5', name: 'My approach', imported: false };
const stored: UploadGroupDetails = {
	...listed,
	description: 'BM25 with expansion',
	paperUrl: 'https://example.org/paper',
	renameTo: 'run.txt'
};

async function show(load: () => Promise<UploadGroupDetails | undefined> = async () => stored) {
	const handlers = { onsave: vi.fn(async () => {}), ondelete: vi.fn() };
	await render(UploadGroupCard, { group: listed, load, ...handlers });
	return handlers;
}

describe('UploadGroupCard.svelte', () => {
	it('shows the details, which the list does not have', async () => {
		await show();

		await expect.element(page.getByText('BM25 with expansion')).toBeVisible();
		await expect.element(page.getByRole('link', { name: stored.paperUrl })).toBeVisible();
		await expect.element(page.getByText(/^Renamed to/)).toMatchTextContent('Renamed to run.txt');
	});

	it('edits the stored description and paper instead of clearing them', async () => {
		const { onsave } = await show();

		await page.getByRole('button', { name: 'Edit' }).click();
		const dialog = page.getByRole('dialog', { name: 'Edit My approach' });
		await dialog.getByRole('textbox', { name: 'Name' }).fill('Renamed approach');
		await dialog.getByRole('button', { name: 'Save' }).click();

		await expect.element(dialog).not.toBeInTheDocument();
		expect(onsave).toHaveBeenCalledWith({
			name: 'Renamed approach',
			description: 'BM25 with expansion',
			paperUrl: 'https://example.org/paper'
		});
		await expect.element(page.getByText('BM25 with expansion')).toBeVisible();
	});

	it('does not offer to edit before the details are there', async () => {
		await show(() => new Promise(() => {}));

		await expect.element(page.getByRole('button', { name: 'Edit' })).toBeDisabled();
		await expect.element(page.getByRole('button', { name: 'Delete' })).toBeEnabled();
	});

	it('says why the details are missing and loads them again', async () => {
		const load = vi
			.fn(async (): Promise<UploadGroupDetails | undefined> => stored)
			.mockRejectedValueOnce(new DataSourceError('network', 'offline'));
		await show(load);

		await expect.element(page.getByRole('alert')).toMatchTextContent(/could not be reached/);
		await expect.element(page.getByRole('button', { name: 'Edit' })).toBeDisabled();
		await page.getByRole('button', { name: 'Try again' }).click();

		await expect.element(page.getByText('BM25 with expansion')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Edit' })).toBeEnabled();
	});
});
