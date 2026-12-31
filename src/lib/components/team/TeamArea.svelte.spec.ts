import { page } from 'vitest/browser';
import { createRawSnippet, type ComponentProps } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TeamSoftwareEntry } from '#lib/data/model.ts';
import type { RunService } from '#lib/data/run-service.ts';
import type { TeamRegistrationService } from '#lib/data/team-registration-service.ts';
import type { SoftwareService } from '#lib/data/software-service.ts';
import TeamArea from './TeamArea.svelte';

// The tests render the area without an app around it, so the page and navigation are replaced.
const { router, goto } = vi.hoisted(() => ({
	router: {
		page: { route: { id: '/tasks/[id]/submissions/[team]/code' as string | null }, params: {} }
	},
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
		router.page.route.id = '/tasks/[id]/submissions/[team]/code';
	});

	it('puts the team into the links', async () => {
		await show(['demo-team']);

		await expect.element(page.getByText('Section content')).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: /^Code/ }))
			.toHaveAttribute('href', '/tasks/touche/submissions/demo-team/code');
	});

	it('offers the registration only to a team that has one', async () => {
		const registered = {
			get: async () => ({ id: 'demo-team', name: 'Demo' })
		} as unknown as TeamRegistrationService;
		await render(TeamArea, {
			taskId: 'touche',
			submitter: { userId: 'demo-user', teamId: 'demo-team' },
			teamIds: ['demo-team'],
			software: pending<SoftwareService>(),
			runs: pending<RunService>(),
			registration: async () => registered,
			children
		});

		await expect
			.element(page.getByRole('link', { name: /^Your Registration/ }))
			.toHaveAttribute('href', '/tasks/touche/submissions/demo-team/registration');
	});

	it('hides the registration from a team without one', async () => {
		await show(['demo-team']);

		expect(page.getByRole('link', { name: /^Your Registration/ }).query()).toBeNull();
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
