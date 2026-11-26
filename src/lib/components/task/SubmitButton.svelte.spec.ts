import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SubmitButton from './SubmitButton.svelte';
import type { SubmitAccessStatus } from './submit-access.svelte.ts';

function show(status: SubmitAccessStatus) {
	const handlers = { onsubmit: vi.fn(), onregister: vi.fn(), onretry: vi.fn() };
	return {
		...handlers,
		rendered: render(SubmitButton, { status, loginHref: '/login?next=%2Ftasks%2Ft', ...handlers })
	};
}

describe('SubmitButton.svelte', () => {
	it('is disabled while the access is checked', async () => {
		await show({ kind: 'loading' }).rendered;

		await expect.element(page.getByRole('button', { name: 'Submit' })).toBeDisabled();
	});

	it('sends guests to sign in', async () => {
		await show({ kind: 'signed-out' }).rendered;

		await expect
			.element(page.getByRole('link', { name: 'Submit' }))
			.toHaveAttribute('href', '/login?next=%2Ftasks%2Ft');
	});

	it('submits as the only team at once', async () => {
		const { onsubmit, rendered } = show({ kind: 'teams', userId: 'jonas', teamIds: ['team-a'] });
		await rendered;

		await page.getByRole('button', { name: 'Submit' }).click();
		expect(onsubmit).toHaveBeenCalledWith('team-a');
	});

	it('asks which team to submit as if there are several', async () => {
		const { onsubmit, rendered } = show({
			kind: 'teams',
			userId: 'jonas',
			teamIds: ['team-a', 'team-b']
		});
		await rendered;

		await page.getByRole('button', { name: 'Submit' }).click();
		expect(onsubmit).not.toHaveBeenCalled();
		await page.getByRole('button', { name: 'Submit as team-b' }).click();

		expect(onsubmit).toHaveBeenCalledWith('team-b');
		// The menu closes; hidden, it is only found by its text.
		await expect.element(page.getByText('Submit as team-b')).not.toBeVisible();
	});

	it('offers to register if the task requires a team', async () => {
		const { onregister, rendered } = show({ kind: 'register', userId: 'jonas' });
		await rendered;

		await expect.element(page.getByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
		await page.getByRole('button', { name: 'Register' }).click();
		expect(onregister).toHaveBeenCalledOnce();
	});

	it('checks again after a failure', async () => {
		const { onretry, rendered } = show({ kind: 'failed' });
		await rendered;

		await page.getByRole('button', { name: 'Check teams again' }).click();
		expect(onretry).toHaveBeenCalledOnce();
	});
});
