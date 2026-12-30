import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { ApiKeyFieldError } from '#lib/data/api-key-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import ApiKeyForm from './ApiKeyForm.svelte';

const GROUPS = ['tira_org_webis', 'tira_vm_team-a'];
const create = () => page.getByRole('button', { name: 'Create API key' }).last();

function setup(submit = vi.fn(async () => {}), groups = GROUPS) {
	const oncancel = vi.fn();
	return { submit, oncancel, ...render(ApiKeyForm, { groups, submit, oncancel }) };
}

describe('ApiKeyForm.svelte', () => {
	it('ticks every group and permission at first and sends them with the name and expiry', async () => {
		const { submit } = setup();

		await page.getByLabelText('Name', { exact: true }).fill('  CI  ');
		await create().click();

		expect(submit).toHaveBeenCalledOnce();
		const [sent] = submit.mock.calls[0] as unknown as [
			{ name: string; scopes: string[]; groups: string[]; expiresAt: string }
		];
		expect(sent.name).toBe('CI');
		expect(sent.scopes).toHaveLength(6);
		expect(sent.groups).toEqual(GROUPS);
		const days = (new Date(sent.expiresAt).getTime() - Date.now()) / 86_400_000;
		expect(days).toBeGreaterThan(89.9);
		expect(days).toBeLessThanOrEqual(90);
	});

	it('puts the selection shortcuts above the groups', async () => {
		setup();

		const none = await page.getByRole('button', { name: 'Select none' }).element();
		const first = await page.getByLabelText('Organization webis').element();
		expect(none.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

		await page.getByRole('button', { name: 'Select none' }).click();
		await expect.element(page.getByLabelText('Organization webis')).not.toBeChecked();
		await expect.element(page.getByLabelText('Team team-a')).not.toBeChecked();
		await page.getByRole('button', { name: 'Select all' }).click();
		await expect.element(page.getByLabelText('Team team-a')).toBeChecked();
	});

	it('offers only the groups that keys can have and sends nothing else', async () => {
		const { submit } = setup(
			vi.fn(async () => {}),
			['admins', 'staff', ...GROUPS, 'tira_reviewer']
		);

		await expect.element(page.getByText('Team team-a')).toBeInTheDocument();
		await expect.element(page.getByText('staff')).not.toBeInTheDocument();
		await expect.element(page.getByText('Administrator (admins)')).not.toBeInTheDocument();
		await page.getByRole('textbox', { name: 'Name' }).fill('CI');
		await create().click();

		const [sent] = submit.mock.calls[0] as unknown as [{ groups: string[] }];
		expect(sent.groups).toEqual([...GROUPS, 'tira_reviewer']);
	});

	it('does not show groups if the user has none', async () => {
		setup(
			vi.fn(async () => {}),
			[]
		);

		await expect.element(page.getByText(/Teams and organizations/)).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
	});

	it('says what is wrong, also next to the button, and does not send', async () => {
		const { submit } = setup();
		await page.getByLabelText('Change tasks').click();
		for (const label of [
			'Read datasets',
			'Read organizations',
			'Change organizations',
			'Read tasks',
			'Read your account'
		]) {
			await page.getByLabelText(label).click();
		}
		await expect.element(page.getByText(/Please give the key a name/)).not.toBeInTheDocument();

		await create().click();

		await expect.element(page.getByText('Please give the key a name')).toBeVisible();
		await expect.element(page.getByText(/Choose at least one/)).toBeVisible();
		await expect.element(page.getByText('Please check the marked fields.')).toBeVisible();
		expect(submit).not.toHaveBeenCalled();
	});

	it('puts a message of the backend at its field, and a failure next to the button', async () => {
		const submit = vi
			.fn()
			.mockRejectedValueOnce(new ApiKeyFieldError('invalid', { groups: 'Not your group.' }))
			.mockRejectedValueOnce(new DataSourceError('network', 'down'))
			.mockResolvedValueOnce(undefined);
		setup(submit);
		await page.getByLabelText('Name', { exact: true }).fill('CI');

		await create().click();
		await expect.element(page.getByText('Not your group.')).toBeVisible();

		await create().click();
		await expect.element(page.getByText('Not your group.')).not.toBeInTheDocument();
		await expect.element(page.getByRole('alert')).toBeVisible();

		await create().click();
		expect(submit).toHaveBeenCalledTimes(3);
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('cancels', async () => {
		const { oncancel, submit } = setup();

		await page.getByRole('button', { name: 'Cancel' }).click();

		expect(oncancel).toHaveBeenCalledOnce();
		expect(submit).not.toHaveBeenCalled();
	});
});
