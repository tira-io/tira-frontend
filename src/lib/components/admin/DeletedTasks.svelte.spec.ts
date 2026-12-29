import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { AdminService } from '#lib/data/admin-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import type { DeletedTask } from '#lib/data/model.ts';
import DeletedTasks from './DeletedTasks.svelte';

const { navigation } = vi.hoisted(() => ({ navigation: { invalidateAll: vi.fn() } }));
vi.mock('$app/navigation', () => ({ invalidateAll: navigation.invalidateAll }));

const spam: DeletedTask = {
	id: 'spam__DELETED__1',
	originalId: 'spam',
	name: 'Spam detection',
	organizerName: 'Webis',
	datasetCount: 2,
	runCount: 14
};

function serviceWith(tasks: DeletedTask[]) {
	const service = {
		listDeletedTasks: vi.fn(async () => tasks),
		restoreTask: vi.fn(async () => 'spam')
	};
	return { service, load: async () => service as unknown as AdminService };
}

async function open() {
	await page.getByText(/^Deleted tasks/).click();
}

beforeEach(() => navigation.invalidateAll.mockReset().mockResolvedValue(undefined));

describe('DeletedTasks.svelte', () => {
	it('counts the deleted tasks and lists them when opened', async () => {
		await render(DeletedTasks, { service: serviceWith([spam]).load });
		await expect.element(page.getByText('Deleted tasks (1)')).toBeVisible();

		await open();

		const row = page.getByRole('row', { name: /Spam detection/ });
		await expect.element(row).toMatchTextContent('spam');
		await expect.element(row).toMatchTextContent('Webis');
		await expect.element(row).toMatchTextContent('14');
	});

	it('says so when no task was deleted', async () => {
		await render(DeletedTasks, { service: serviceWith([]).load });

		await open();

		await expect.element(page.getByText('No task was deleted.')).toBeVisible();
	});

	it('shows why the list could not be loaded', async () => {
		const load = async () => {
			throw new DataSourceError('forbidden', 'Admins only');
		};
		await render(DeletedTasks, { service: load });

		await open();

		await expect.element(page.getByRole('alert')).toBeVisible();
	});

	it('restores a task after the confirmation and reloads the list', async () => {
		const { service, load } = serviceWith([spam]);
		await render(DeletedTasks, { service: load });
		await open();

		await page.getByRole('button', { name: 'Restore', exact: true }).click();
		await expect.element(page.getByRole('dialog', { name: 'Restore task' })).toBeVisible();
		await page.getByRole('button', { name: 'Restore task' }).click();

		await vi.waitFor(() => expect(service.restoreTask).toHaveBeenCalledWith('spam__DELETED__1'));
		await vi.waitFor(() => expect(navigation.invalidateAll).toHaveBeenCalled());
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		expect(service.listDeletedTasks).toHaveBeenCalledTimes(2);
	});

	it('keeps the dialog open and shows the reason when restoring fails', async () => {
		const { service, load } = serviceWith([spam]);
		service.restoreTask.mockRejectedValue(new DataSourceError('server', 'The ID is taken.'));
		await render(DeletedTasks, { service: load });
		await open();

		await page.getByRole('button', { name: 'Restore', exact: true }).click();
		await page.getByRole('button', { name: 'Restore task' }).click();

		await expect.element(page.getByRole('dialog').getByRole('alert')).toBeVisible();
		expect(navigation.invalidateAll).not.toHaveBeenCalled();
	});
});
