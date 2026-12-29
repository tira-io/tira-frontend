import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { ApiKeyFieldError, type ApiKey, type ApiKeyService } from '#lib/data/api-key-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import type { SignedInUser } from '#lib/data/session-service.ts';
import ApiKeysView from './ApiKeysView.svelte';

const USER: SignedInUser = {
	kind: 'user',
	username: 'jo',
	admin: false,
	teams: ['team-a'],
	organizerOf: ['webis'],
	groups: ['tira_org_webis', 'tira_vm_team-a']
};

const token = (id: string, attributes: Partial<ApiKey> = {}): ApiKey => ({
	id,
	name: `Key ${id}`,
	scopes: ['tasks:read'],
	groups: [],
	createdAt: '2026-01-01T10:00:00Z',
	expiresAt: '2026-06-01T10:00:00Z',
	kind: 'key',
	current: false,
	...attributes
});

const session = (id: string, current = false) =>
	token(id, { name: 'Login', scopes: ['*'], groups: undefined, kind: 'session', current });

function setup(
	tokens: ApiKey[] = [],
	viewer: SignedInUser | { kind: 'guest' } | undefined | 'loading' = USER
) {
	const api = {
		list: vi.fn(async () => tokens),
		create: vi.fn(async (key) => ({ ...token('new', { name: key.name }), key: 'tira_secret' })),
		revoke: vi.fn(async () => {})
	} satisfies ApiKeyService;
	const onlogout = vi.fn(async () => {});
	const props = {
		viewer: viewer === 'loading' ? undefined : viewer,
		loginHref: () => '/login?next=%2Faccount%2Fapi-keys',
		service: async () => api,
		onlogout
	};
	return { api, onlogout, props };
}

async function fillForm({ name = 'CI' } = {}) {
	await page.getByRole('button', { name: 'Create API key' }).first().click();
	await page.getByLabelText('Name', { exact: true }).fill(name);
}

describe('ApiKeysView.svelte', () => {
	it('asks guests to sign in and loads nothing', async () => {
		const { api, props } = setup([], { kind: 'guest' });
		await render(ApiKeysView, props);

		await expect
			.element(page.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', '/login?next=%2Faccount%2Fapi-keys');
		expect(api.list).not.toHaveBeenCalled();
	});

	it('shows nothing but a placeholder while the viewer loads', async () => {
		const { api, props } = setup([], 'loading');
		await render(ApiKeysView, props);

		await expect.element(page.getByText('Loading…')).toBeVisible();
		expect(api.list).not.toHaveBeenCalled();
	});

	it('says so where there is no sign-in', async () => {
		const { props } = setup();
		await render(ApiKeysView, { ...props, service: async () => undefined });

		await expect.element(page.getByText(/has no sign-in/)).toBeVisible();
	});

	it('lists keys with what they may do and sessions apart, marking the one in use', async () => {
		const { props } = setup([
			token('1', {
				name: 'CI',
				scopes: ['tasks:read', 'tasks:write'],
				groups: ['tira_org_webis'],
				limitedTo: ['tasks/touche']
			}),
			token('2', { name: 'Plain' }),
			session('3', true),
			session('4')
		]);
		await render(ApiKeysView, props);

		const rows = page.getByRole('row');
		await expect
			.element(rows.filter({ hasText: 'CI' }))
			.toHaveTextContent('tasks:read, tasks:write');
		await expect.element(rows.filter({ hasText: 'CI' })).toHaveTextContent('Organization webis');
		await expect.element(rows.filter({ hasText: 'CI' })).toHaveTextContent('tasks/touche');
		await expect.element(rows.filter({ hasText: 'Plain' })).toHaveTextContent('None');
		await expect.element(rows.filter({ hasText: 'Plain' })).toHaveTextContent('Everything');
		await expect.element(page.getByText('This session')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Sign out here' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'End session' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Revoke' })).toHaveLength(2);
	});

	it('shows why loading failed and tries again', async () => {
		const { api, props } = setup();
		api.list.mockRejectedValueOnce(new DataSourceError('network', 'down'));
		await render(ApiKeysView, props);

		await expect.element(page.getByRole('alert')).toHaveTextContent('could not be reached');
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByText('You have no API key yet.')).toBeVisible();
	});

	it('creates a key with everything ticked at first', async () => {
		const { api, props } = setup();
		await render(ApiKeysView, props);

		await fillForm();
		await page.getByRole('button', { name: 'Create API key' }).last().click();

		await expect.element(page.getByTestId('api-key-secret')).toHaveTextContent('tira_secret');
		expect(api.create).toHaveBeenCalledOnce();
		const [sent] = api.create.mock.calls[0];
		expect(sent.name).toBe('CI');
		expect(sent.scopes).toHaveLength(6);
		expect(sent.groups).toEqual(['tira_org_webis', 'tira_vm_team-a']);
		expect(sent.limitedTo).toBeUndefined();
		// Created, and the list is refreshed behind the dialog.
		expect(api.list).toHaveBeenCalledTimes(2);
	});

	it('shows the secret once: closing the dialog removes it from the page', async () => {
		const { props } = setup();
		await render(ApiKeysView, props);
		await fillForm();
		await page.getByRole('button', { name: 'Create API key' }).last().click();
		await expect.element(page.getByRole('alert')).toHaveTextContent('cannot be shown again');

		await page.getByRole('button', { name: 'Done' }).click();

		await expect.element(page.getByText('tira_secret')).not.toBeInTheDocument();
	});

	it('sends only the groups that are ticked, none or all with the shortcuts', async () => {
		const { api, props } = setup();
		await render(ApiKeysView, props);

		await fillForm();
		await page.getByLabelText('Team team-a').click();
		await page.getByRole('button', { name: 'Create API key' }).last().click();
		await expect.element(page.getByTestId('api-key-secret')).toBeVisible();
		expect(api.create.mock.calls[0][0].groups).toEqual(['tira_org_webis']);

		await page.getByRole('button', { name: 'Done' }).click();
		await fillForm({ name: 'None' });
		await page.getByRole('button', { name: 'Select none' }).click();
		await page.getByRole('button', { name: 'Create API key' }).last().click();
		await expect.element(page.getByTestId('api-key-secret')).toBeVisible();
		expect(api.create.mock.calls[1][0].groups).toEqual([]);

		await page.getByRole('button', { name: 'Done' }).click();
		await fillForm({ name: 'All' });
		await page.getByRole('button', { name: 'Select none' }).click();
		await page.getByRole('button', { name: 'Select all' }).click();
		await page.getByRole('button', { name: 'Create API key' }).last().click();
		await expect.element(page.getByTestId('api-key-secret')).toBeVisible();
		expect(api.create.mock.calls[2][0].groups).toEqual(['tira_org_webis', 'tira_vm_team-a']);
	});

	it('offers no groups if the user has none', async () => {
		const { props } = setup([], { ...USER, groups: [] });
		await render(ApiKeysView, props);
		await page.getByRole('button', { name: 'Create API key' }).click();

		await expect.element(page.getByText(/Teams and organizations/)).not.toBeInTheDocument();
	});

	it('sends the expiry that is chosen', async () => {
		const { api, props } = setup();
		await render(ApiKeysView, props);

		await fillForm();
		await page.getByLabelText('Expires after').selectOptions('30');
		await page.getByRole('button', { name: 'Create API key' }).last().click();

		await expect.element(page.getByTestId('api-key-secret')).toBeVisible();
		const [sent] = api.create.mock.calls[0];
		expect(sent.limitedTo).toBeUndefined();
		const days = (new Date(sent.expiresAt).getTime() - Date.now()) / 86_400_000;
		expect(days).toBeGreaterThan(29.9);
		expect(days).toBeLessThanOrEqual(30);
	});

	it('does not send an invalid form, and says what to fix', async () => {
		const { api, props } = setup();
		await render(ApiKeysView, props);

		await page.getByRole('button', { name: 'Create API key' }).click();
		await expect
			.element(page.getByText('Please give the key a name', { exact: false }))
			.not.toBeInTheDocument();
		for (const label of ['Read datasets', 'Read organizations', 'Change organizations']) {
			await page.getByLabelText(label).click();
		}
		for (const label of ['Read tasks', 'Change tasks', 'Read your account']) {
			await page.getByLabelText(label).click();
		}
		await page.getByRole('button', { name: 'Create API key' }).last().click();

		await expect.element(page.getByText(/Please give the key a name/)).toBeVisible();
		await expect.element(page.getByText(/Choose at least one/)).toBeVisible();
		await expect.element(page.getByText('Please check the marked fields.')).toBeVisible();
		expect(api.create).not.toHaveBeenCalled();
	});

	it('shows the errors of the backend at their fields and lets the user try again', async () => {
		const { api, props } = setup();
		api.create.mockRejectedValueOnce(
			new ApiKeyFieldError('invalid', { groups: 'You do not belong to: admins.' })
		);
		await render(ApiKeysView, props);

		await fillForm();
		await page.getByRole('button', { name: 'Create API key' }).last().click();
		await expect.element(page.getByText('You do not belong to: admins.')).toBeVisible();

		await page.getByRole('button', { name: 'Create API key' }).last().click();
		await expect.element(page.getByTestId('api-key-secret')).toBeVisible();
	});

	it('keeps the form open and tells why if the key could not be created', async () => {
		const { api, props } = setup();
		api.create.mockRejectedValueOnce(new DataSourceError('network', 'down'));
		await render(ApiKeysView, props);

		await fillForm();
		await page.getByRole('button', { name: 'Create API key' }).last().click();

		await expect.element(page.getByRole('alert')).toHaveTextContent('could not be reached');
		await expect.element(page.getByLabelText('Name', { exact: true })).toHaveValue('CI');
	});

	it('revokes a key only after confirmation', async () => {
		const { api, props } = setup([token('1', { name: 'CI' })]);
		await render(ApiKeysView, props);

		await page.getByRole('button', { name: 'Revoke' }).click();
		await expect.element(page.getByText(/stop working immediately/)).toBeVisible();
		await page.getByRole('button', { name: 'Cancel' }).click();
		expect(api.revoke).not.toHaveBeenCalled();

		await page.getByRole('button', { name: 'Revoke' }).click();
		await page.getByRole('button', { name: 'Revoke key' }).click();
		await vi.waitFor(() => expect(api.revoke).toHaveBeenCalledWith('1'));
		await expect.element(page.getByText(/stop working immediately/)).not.toBeInTheDocument();
		expect(api.list).toHaveBeenCalledTimes(2);
	});

	it('keeps the dialog open if revoking failed', async () => {
		const { api, props } = setup([token('1')]);
		api.revoke.mockRejectedValueOnce(new DataSourceError('forbidden', 'no'));
		await render(ApiKeysView, props);

		await page.getByRole('button', { name: 'Revoke' }).click();
		await page.getByRole('button', { name: 'Revoke key' }).click();

		await expect.element(page.getByRole('alert')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Revoke key' })).toBeVisible();
	});

	it('ends another session with the service, and the own one by signing out', async () => {
		const { api, onlogout, props } = setup([session('3', true), session('4')]);
		await render(ApiKeysView, props);

		await page.getByRole('button', { name: 'End session' }).click();
		await userEvent.click(page.getByRole('button', { name: 'End session' }).last());
		await vi.waitFor(() => expect(api.revoke).toHaveBeenCalledWith('4'));
		expect(onlogout).not.toHaveBeenCalled();

		await page.getByRole('button', { name: 'Sign out here' }).click();
		await userEvent.click(page.getByRole('button', { name: 'Sign out here' }).last());
		await vi.waitFor(() => expect(onlogout).toHaveBeenCalledOnce());
		expect(api.revoke).toHaveBeenCalledTimes(1);
	});
});
