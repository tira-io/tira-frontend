import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SearchField from '../search/SearchField.svelte';

describe('SearchField.svelte', () => {
	it('is labelled for assistive technology', async () => {
		await render(SearchField, { label: 'Search TIRA', placeholder: 'Search' });

		await expect.element(page.getByRole('searchbox', { name: 'Search TIRA' })).toBeVisible();
	});

	it('gives every instance its own label association', async () => {
		await render(SearchField, { label: 'First' });
		await render(SearchField, { label: 'Second' });

		await expect.element(page.getByRole('searchbox', { name: 'First' })).toBeVisible();
		await expect.element(page.getByRole('searchbox', { name: 'Second' })).toBeVisible();
	});

	it('shows no clear button unless clearable', async () => {
		await render(SearchField, { label: 'Filter', value: 'abc' });

		await expect
			.element(page.getByRole('button', { name: 'Clear search' }))
			.not.toBeInTheDocument();
	});

	it('clears the value, notifies the caller and keeps focus in the field', async () => {
		const onclear = vi.fn();
		await render(SearchField, { label: 'Filter', clearable: true, onclear });
		const input = page.getByRole('searchbox', { name: 'Filter' });

		await expect
			.element(page.getByRole('button', { name: 'Clear search' }))
			.not.toBeInTheDocument();

		await userEvent.type(input, 'team');
		await expect.element(input).toHaveValue('team');

		await userEvent.click(page.getByRole('button', { name: 'Clear search' }));

		await expect.element(input).toHaveValue('');
		await expect.element(input).toHaveFocus();
		expect(onclear).toHaveBeenCalledOnce();
		await expect
			.element(page.getByRole('button', { name: 'Clear search' }))
			.not.toBeInTheDocument();
	});
});
