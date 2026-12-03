import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import type { TaskSettings } from '#lib/data/model.ts';
import TaskForm from './TaskForm.svelte';

const existing: TaskSettings = {
	id: 'touche-image-retrieval',
	name: 'Touché Image Retrieval',
	description: 'Find images for arguments.',
	website: 'https://touche.webis.de',
	organizerId: 'webis',
	type: 'standard',
	featured: false,
	requireRegistration: true,
	requireGroups: false,
	restrictGroups: false,
	allowedTeams: [],
	helpCommand: '',
	helpText: '',
	hideCliUpload: false,
	allowNetworkAccessOnRequest: false,
	irReranking: { image: '', command: '', resource: '' },
	advanced: {}
};

async function show(props: Partial<Parameters<typeof render<typeof TaskForm>>[1]> = {}) {
	const handlers = { onclose: vi.fn(), onsubmit: vi.fn(async () => {}) };
	await render(TaskForm, { ...handlers, ...props });
	return handlers;
}

describe('TaskForm.svelte', () => {
	it('edits a task in the same form, filled with its settings', async () => {
		await show({ task: existing });

		await expect.element(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
		await expect.element(page.getByRole('textbox', { name: 'Name' })).toHaveValue(existing.name);
		await expect
			.element(page.getByRole('textbox', { name: 'ID' }))
			.toHaveValue('touche-image-retrieval');
		await expect
			.element(page.getByRole('textbox', { name: 'Description' }))
			.toHaveValue(existing.description);
	});

	it('saves the edited settings', async () => {
		const { onsubmit } = await show({ task: existing });

		await page.getByRole('textbox', { name: 'Name' }).fill('Touché 2026');
		await page.getByRole('button', { name: 'Next' }).click();
		await page.getByRole('button', { name: 'Save changes' }).click();

		expect(onsubmit).toHaveBeenCalledWith({ ...existing, name: 'Touché 2026' });
	});

	it('stays open and says why when saving fails', async () => {
		const { onsubmit, onclose } = await show({ task: existing });
		onsubmit.mockRejectedValueOnce(new DataSourceError('forbidden', 'Forbidden'));

		await page.getByRole('button', { name: 'Next' }).click();
		await page.getByRole('button', { name: 'Save changes' }).click();

		await expect.element(page.getByRole('alert')).toBeVisible();
		expect(onclose).not.toHaveBeenCalled();
	});

	it('creates a task starting with what to prepare', async () => {
		await show({ organizers: ['webis'] });

		await expect.element(page.getByRole('dialog', { name: 'New task' })).toBeVisible();
		await expect.element(page.getByRole('heading', { name: 'Before you start' })).toBeVisible();
		await page.getByRole('button', { name: 'Next' }).click();

		await page.getByRole('textbox', { name: 'Name' }).fill('News Bias 2026');
		await expect.element(page.getByRole('textbox', { name: 'ID' })).toHaveValue('news-bias-2026');
		expect(page.getByRole('combobox', { name: 'Organizer' }).query()).toBeNull();
	});
});
