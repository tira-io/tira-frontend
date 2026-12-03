import { page, userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ListField from './ListField.svelte';

const MEASURES = [
	{ value: 'nDCG@10', detail: 'Normalized DCG at 10' },
	{ value: 'RR', detail: 'Reciprocal rank' },
	{ value: 'P@10', detail: 'Precision at 10' }
];

async function show(values: string[] = []) {
	const props = $state({ label: 'Measures', values, suggestions: MEASURES });
	await render(ListField, props);
	const input = page.getByRole('combobox', { name: 'Measures' });
	const chips = () => [...document.querySelectorAll('.chip-text')].map((chip) => chip.textContent);
	return { props, input, chips };
}

describe('ListField.svelte', () => {
	it('shows each value as a chip that can be removed', async () => {
		const { props, chips } = await show(['nDCG@10', 'RR']);

		expect(chips()).toEqual(['nDCG@10', 'RR']);
		await page.getByRole('button', { name: 'Remove nDCG@10' }).click();

		expect(props.values).toEqual(['RR']);
	});

	it('adds what was typed with Enter, in the spelling of a matching suggestion', async () => {
		const { props, input } = await show();

		await input.fill('ndcg@10');
		await userEvent.keyboard('{Enter}');
		await input.fill('MAP');
		await userEvent.keyboard('{Enter}');

		expect(props.values).toEqual(['nDCG@10', 'MAP']);
		await expect.element(input).toHaveValue('');
	});

	it('offers matching suggestions, picked with the arrow keys or the mouse', async () => {
		const { props, input } = await show(['RR']);

		await input.click();
		const listbox = page.getByRole('listbox', { name: 'Suggestions for Measures' });
		await expect.element(listbox).toBeVisible();
		// Values already in the list are not offered again.
		expect(listbox.getByRole('option').elements()).toHaveLength(2);

		await input.fill('p@');
		await userEvent.keyboard('{ArrowDown}');
		await expect
			.element(listbox.getByRole('option', { name: /P@10/ }))
			.toHaveAttribute('aria-selected', 'true');
		await userEvent.keyboard('{Enter}');
		expect(props.values).toEqual(['RR', 'P@10']);

		await input.click();
		await listbox.getByRole('option', { name: /nDCG@10/ }).click();
		expect(props.values).toEqual(['RR', 'P@10', 'nDCG@10']);
	});

	it('turns a pasted list into one chip per item', async () => {
		const { props, input } = await show();

		await input.click();
		const data = new DataTransfer();
		data.setData('text/plain', 'nDCG@10, RR\nP@10\nRR');
		input
			.element()
			.dispatchEvent(
				new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
			);

		await expect.poll(() => props.values).toEqual(['nDCG@10', 'RR', 'P@10']);
	});

	it('ends an item on a typed comma, and keeps what was typed when leaving', async () => {
		const { props, input } = await show();

		await input.click();
		await userEvent.keyboard('team-a,team-b');
		expect(props.values).toEqual(['team-a']);
		await userEvent.tab();

		expect(props.values).toEqual(['team-a', 'team-b']);
	});

	it('removes the last chip with Backspace in the empty input', async () => {
		const { props, input } = await show(['nDCG@10', 'RR']);

		await input.click();
		await userEvent.keyboard('{Backspace}');

		expect(props.values).toEqual(['nDCG@10']);
	});

	it('closes the suggestions with Escape', async () => {
		const { input } = await show();

		await input.click();
		await expect.element(input).toHaveAttribute('aria-expanded', 'true');
		await userEvent.keyboard('{Escape}');

		await expect.element(input).toHaveAttribute('aria-expanded', 'false');
	});
});
