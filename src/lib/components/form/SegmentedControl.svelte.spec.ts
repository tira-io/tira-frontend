import { page, userEvent } from 'vitest/browser';
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SegmentedControl from './SegmentedControl.svelte';

it('switches between its options, also with the arrow keys', async () => {
	let value = 'all';
	await render(SegmentedControl<string>, {
		label: 'Paper type',
		options: [
			{ value: 'all', label: 'All 3' },
			{ value: 'overview', label: 'Overview 1' },
			{ value: 'citing', label: 'Citing 2' }
		],
		get value() {
			return value;
		},
		set value(chosen) {
			value = chosen;
		}
	});

	await expect.element(page.getByRole('group', { name: 'Paper type' })).toBeVisible();
	await expect.element(page.getByRole('radio', { name: 'All 3' })).toBeChecked();

	await page.getByText('Overview 1').click();
	expect(value).toBe('overview');

	await userEvent.keyboard('{ArrowRight}');
	expect(value).toBe('citing');
});
