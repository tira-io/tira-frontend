import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import type { TaskSettings } from '#lib/data/model.ts';
import AdminTaskPage from './+page.svelte';

const { admin, navigation } = vi.hoisted(() => ({
	admin: {
		taskId: 'spam',
		platformAdmin: true,
		settings: {
			value: undefined as unknown,
			status: { kind: 'ready' },
			ensure: vi.fn(),
			load: vi.fn()
		},
		service: { deleteTask: vi.fn() },
		act: async (action: (service: unknown) => unknown) => action(admin.service)
	},
	navigation: { goto: vi.fn(), invalidateAll: vi.fn() }
}));
vi.mock('$app/navigation', () => navigation);
vi.mock('$app/paths', () => ({
	resolve: (path: string, params?: { id: string }) => path.replace('[id]', params?.id ?? '')
}));
vi.mock('#lib/components/admin/admin-state.svelte.ts', () => ({ getAdminState: () => admin }));

const settings = {
	id: 'spam',
	name: 'Spam detection',
	description: '',
	website: '',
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
} satisfies TaskSettings;

beforeEach(() => {
	admin.platformAdmin = true;
	admin.settings.value = settings;
	admin.service.deleteTask.mockReset().mockResolvedValue(undefined);
	navigation.goto.mockReset().mockResolvedValue(undefined);
	navigation.invalidateAll.mockReset().mockResolvedValue(undefined);
});

async function openDeleteDialog() {
	await page.getByRole('button', { name: 'Delete task' }).click();
	return page.getByRole('dialog', { name: 'Delete task' });
}

describe('task admin page: deleting the task', () => {
	it('offers the danger zone to platform admins only', async () => {
		admin.platformAdmin = false;
		await render(AdminTaskPage);

		await expect.element(page.getByText('Task settings')).toBeVisible();
		expect(page.getByText('Danger zone').elements()).toHaveLength(0);
	});

	it('deletes the task after the confirmation and leaves for the task list', async () => {
		await render(AdminTaskPage);

		const dialog = await openDeleteDialog();
		await dialog.getByRole('button', { name: 'Delete task' }).click();

		await vi.waitFor(() => expect(admin.service.deleteTask).toHaveBeenCalledWith('spam'));
		await vi.waitFor(() => expect(navigation.goto).toHaveBeenCalledWith('/tasks'));
		expect(navigation.invalidateAll).toHaveBeenCalled();
	});

	it('shows the refusal for datasets that are not deleted and links to them', async () => {
		admin.service.deleteTask.mockRejectedValue(
			new DataSourceError('server', 'Delete all datasets first: dataset-a')
		);
		await render(AdminTaskPage);

		const dialog = await openDeleteDialog();
		await dialog.getByRole('button', { name: 'Delete task' }).click();

		const alert = dialog.getByRole('alert');
		await expect.element(alert).toMatchTextContent('The task was not deleted.');
		await expect.element(alert).toMatchTextContent('Delete all datasets first: dataset-a');
		await expect
			.element(dialog.getByRole('link', { name: 'Go to the datasets' }))
			.toHaveAttribute('href', '/tasks/spam/admin/datasets');
		expect(navigation.goto).not.toHaveBeenCalled();
	});

	it('does nothing when the confirmation is cancelled', async () => {
		await render(AdminTaskPage);

		const dialog = await openDeleteDialog();
		await dialog.getByRole('button', { name: 'Cancel' }).click();

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		expect(admin.service.deleteTask).not.toHaveBeenCalled();
	});
});
