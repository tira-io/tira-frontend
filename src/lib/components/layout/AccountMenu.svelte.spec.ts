import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { SignedInUser } from '#lib/data/index.ts';
import AccountMenu from './AccountMenu.svelte';

const USER: SignedInUser = {
	kind: 'user',
	username: 'jkeller',
	displayName: 'Jo Keller',
	admin: false,
	teams: ['team-a', 'team-b'],
	organizerOf: []
};

const loginHref = () => '/login?next=%2Ftasks';

describe('AccountMenu.svelte', () => {
	it('shows only a placeholder while the viewer loads', async () => {
		await render(AccountMenu, { viewer: undefined, loginHref, onlogout: vi.fn() });

		await expect.element(page.getByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('button')).not.toBeInTheDocument();
	});

	it('links guests to the sign-in', async () => {
		await render(AccountMenu, { viewer: { kind: 'guest' }, loginHref, onlogout: vi.fn() });

		await expect
			.element(page.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', '/login?next=%2Ftasks');
	});

	it('shows the initials of the user and their teams in the menu', async () => {
		await render(AccountMenu, { viewer: USER, loginHref, onlogout: vi.fn() });

		const avatar = page.getByRole('button', { name: 'Account menu for Jo Keller' });
		await expect.element(avatar).toMatchTextContent('JK');

		await avatar.click();
		await expect.element(page.getByText('jkeller')).toBeVisible();
		await expect.element(page.getByText('2 teams', { exact: false })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'View' }))
			.toHaveAttribute('href', 'https://forum.tira.io/g?type=my');
	});

	it('signs out and reports a failure in the menu', async () => {
		const onlogout = vi
			.fn()
			.mockRejectedValueOnce(new Error('403'))
			.mockResolvedValueOnce(undefined);
		await render(AccountMenu, { viewer: USER, loginHref, onlogout });

		await page.getByRole('button', { name: 'Account menu for Jo Keller' }).click();
		await page.getByRole('button', { name: 'Sign out' }).click();
		await expect.element(page.getByRole('alert')).toMatchTextContent('Signing out failed');

		await userEvent.click(page.getByRole('button', { name: 'Sign out' }));
		expect(onlogout).toHaveBeenCalledTimes(2);
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('links to the API keys if the source has them', async () => {
		await render(AccountMenu, {
			viewer: USER,
			loginHref,
			apiKeysHref: '/api-keys',
			onlogout: vi.fn()
		});

		await page.getByRole('button', { name: 'Account menu for Jo Keller' }).click();
		await expect
			.element(page.getByRole('link', { name: 'Your API keys' }))
			.toHaveAttribute('href', '/api-keys');
	});

	it('has no entry for the API keys without a link', async () => {
		await render(AccountMenu, { viewer: USER, loginHref, onlogout: vi.fn() });

		await page.getByRole('button', { name: 'Account menu for Jo Keller' }).click();
		await expect.element(page.getByRole('link', { name: 'Your API keys' })).not.toBeInTheDocument();
	});
});
