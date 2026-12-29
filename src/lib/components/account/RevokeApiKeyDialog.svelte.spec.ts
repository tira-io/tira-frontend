import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { ApiKey } from '#lib/data/api-key-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import RevokeApiKeyDialog from './RevokeApiKeyDialog.svelte';

const token = (attributes: Partial<ApiKey> = {}): ApiKey => ({
	id: '1',
	name: 'CI',
	scopes: ['tasks:read'],
	groups: [],
	createdAt: '2026-01-01T10:00:00Z',
	expiresAt: '2026-06-01T10:00:00Z',
	kind: 'key',
	current: false,
	...attributes
});

const session = (current: boolean) =>
	token({ name: 'Login', scopes: ['*'], groups: undefined, kind: 'session', current });

describe('RevokeApiKeyDialog.svelte', () => {
	it('says what revoking a key does, and does it', async () => {
		const confirm = vi.fn(async () => {});
		await render(RevokeApiKeyDialog, { token: token(), confirm, oncancel: vi.fn() });

		await expect.element(page.getByText(/stop working immediately/)).toBeVisible();
		await page.getByRole('button', { name: 'Revoke key' }).click();

		expect(confirm).toHaveBeenCalledOnce();
	});

	it('words the end of another session and of the current one differently', async () => {
		const other = await render(RevokeApiKeyDialog, {
			token: session(false),
			confirm: vi.fn(),
			oncancel: vi.fn()
		});
		await expect.element(page.getByRole('button', { name: 'End session' })).toBeVisible();
		await expect.element(page.getByText(/Whoever uses the session/)).toBeVisible();
		await other.unmount();

		await render(RevokeApiKeyDialog, { token: session(true), confirm: vi.fn(), oncancel: vi.fn() });
		await expect.element(page.getByRole('button', { name: 'Sign out here' })).toBeVisible();
		await expect.element(page.getByText(/have to sign in again/)).toBeVisible();
	});

	it('stays open and says why if it failed, and cancels without asking the backend', async () => {
		const confirm = vi.fn().mockRejectedValue(new DataSourceError('network', 'down'));
		const oncancel = vi.fn();
		await render(RevokeApiKeyDialog, { token: token(), confirm, oncancel });

		await page.getByRole('button', { name: 'Revoke key' }).click();
		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Revoke key' })).toBeEnabled();

		await page.getByRole('button', { name: 'Cancel' }).click();
		expect(oncancel).toHaveBeenCalledOnce();
		expect(confirm).toHaveBeenCalledOnce();
	});
});
