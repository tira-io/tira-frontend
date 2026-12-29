import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import FormDialog from './FormDialog.svelte';

const children = createRawSnippet(() => ({ render: () => '<p>Delete <strong>bm25</strong>?</p>' }));

function open(onsubmit: () => Promise<void>) {
	const onclose = vi.fn();
	return {
		onclose,
		rendered: render(FormDialog, {
			title: 'Delete software',
			submitLabel: 'Delete software',
			danger: true,
			onclose,
			onsubmit,
			children
		})
	};
}

describe('FormDialog.svelte', () => {
	it('confirms a deletion in a modal dialog and runs it once', async () => {
		const onsubmit = vi.fn(async () => {});
		await open(onsubmit).rendered;

		await expect.element(page.getByRole('dialog', { name: 'Delete software' })).toBeVisible();
		await expect.element(page.getByText('bm25')).toBeVisible();
		await page.getByRole('button', { name: 'Delete software' }).click();
		expect(onsubmit).toHaveBeenCalledOnce();
	});

	it('cancels without running the action', async () => {
		const onsubmit = vi.fn(async () => {});
		const { onclose, rendered } = open(onsubmit);
		await rendered;

		await page.getByRole('button', { name: 'Cancel' }).click();
		expect(onclose).toHaveBeenCalledOnce();
		expect(onsubmit).not.toHaveBeenCalled();
	});

	it('shows why the action failed and stays open for another try', async () => {
		const onsubmit = vi.fn(async () => {
			throw new DataSourceError('forbidden', 'not yours');
		});
		const { onclose, rendered } = open(onsubmit);
		await rendered;

		await page.getByRole('button', { name: 'Delete software' }).click();
		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent('You may not change this. Ask the TIRA admins for access.');
		await expect.element(page.getByRole('button', { name: 'Delete software' })).toBeEnabled();
		expect(onclose).not.toHaveBeenCalled();
	});
});
