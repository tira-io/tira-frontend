import { page } from 'vitest/browser';
import { createRawSnippet, type ComponentProps } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TeamSoftwareEntry } from '#lib/data/model.ts';
import type { RunService } from '#lib/data/run-service.ts';
import type { SoftwareService } from '#lib/data/software-service.ts';
import TeamArea from './TeamArea.svelte';

// The tests render the area without an app around it, so the page and navigation are replaced.
const { router, goto } = vi.hoisted(() => ({
	router: { page: { route: { id: '/tasks/[id]/submissions/code' as string | null }, params: {} } },
	goto: vi.fn(async () => {})
}));
vi.mock('$app/state', () => ({ page: router.page }));
vi.mock('$app/navigation', () => ({ goto }));

/** Every request stays pending: the tests are about the navigation, not the data. */
function pending<T extends object>(): () => Promise<T> {
	const service = new Proxy({}, { get: () => () => new Promise(() => {}) }) as T;
	return async () => service;
}

const children = createRawSnippet(() => ({ render: () => '<p>Section content</p>' }));

function show(
	teamIds: string[],
	teamId = teamIds[0],
	{ channels, software = pending<SoftwareService>() }: Partial<ComponentProps<typeof TeamArea>> = {}
) {
	return render(TeamArea, {
		taskId: 'touche',
		submitter: { userId: 'demo-user', teamId },
		teamIds,
		channels,
		software,
		runs: pending<RunService>(),
		children
	});
}

describe('TeamArea.svelte', () => {
	beforeEach(() => {
		goto.mockClear();
		router.page.route.id = '/tasks/[id]/submissions/code';
	});

	it('offers no team choice to a user with one team, and keeps the links without ?team=', async () => {
		await show(['demo-team']);

		await expect.element(page.getByText('Section content')).toBeVisible();
		expect(page.getByRole('combobox', { name: 'Team' }).query()).toBeNull();
		await expect
			.element(page.getByRole('link', { name: /^Code/ }))
			.toHaveAttribute('href', '/tasks/touche/submissions/code');
	});

	it('names the team in the links of a user with several teams', async () => {
		await show(['team-a', 'team-b'], 'team-b');

		const select = page.getByRole('combobox', { name: 'Team' });
		await expect.element(select).toHaveValue('team-b');
		await expect
			.element(page.getByRole('link', { name: /^Run uploads/ }))
			.toHaveAttribute('href', '/tasks/touche/submissions/uploads?team=team-b');
		await expect
			.element(page.getByRole('link', { name: /^Code/ }))
			.toHaveAttribute('aria-current', 'page');
	});

	it('switches the team on the same section, dropping its selection', async () => {
		await show(['team-a', 'team-b']);

		await page.getByRole('combobox', { name: 'Team' }).selectOptions('team-b');

		expect(goto).toHaveBeenCalledWith('/tasks/touche/submissions/code?team=team-b', {
			reset: false
		});
	});

	it('lists only the sections the task accepts, and the open one', async () => {
		await show(['demo-team'], 'demo-team', { channels: ['runs'] });

		await expect.element(page.getByRole('link', { name: /^Run uploads/ })).toBeVisible();
		await expect.element(page.getByRole('link', { name: /^Code/ })).toBeVisible();
		await expect.element(page.getByRole('link', { name: /^Jobs/ })).toBeVisible();
		expect(page.getByRole('link', { name: /^Docker software/ }).query()).toBeNull();
	});

	it('keeps a section the task no longer accepts if the team has submissions in it', async () => {
		const software = {
			listSoftware: async (_submitter, _taskId, kind) => ({
				software: kind === 'docker' ? [{ id: '1' } as TeamSoftwareEntry] : [],
				resources: []
			}),
			listUploadGroups: async () => [],
			listJobs: async () => []
		} as Partial<SoftwareService> as SoftwareService;
		await show(['demo-team'], 'demo-team', { channels: ['runs'], software: async () => software });

		await expect.element(page.getByRole('link', { name: /^Docker software/ })).toBeVisible();
	});
});
