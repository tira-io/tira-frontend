import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TaskTabs from './TaskTabs.svelte';

// The tests render the tabs without an app around them, so the current page is replaced.
const { router } = vi.hoisted(() => ({
	router: { page: { route: { id: '/tasks/[id]' as string | null }, params: {} } }
}));
vi.mock('$app/state', () => ({ page: router.page }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn(async () => {}) }));
vi.mock('$app/navigation', () => ({ goto }));

describe('TaskTabs.svelte', () => {
	it('shows the three views without Admin by default', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, { taskId: 'touche' });

		await expect.element(page.getByRole('link', { name: 'Evaluations' })).toBeVisible();
		expect(page.getByRole('link').elements()).toHaveLength(3);
		expect(page.getByRole('link', { name: 'Admin' }).query()).toBeNull();
	});

	it('offers no team choice for one team, and a menu in Submissions for several', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, { taskId: 'touche', submissions: true, teams: ['team-a'] });
		await expect
			.element(page.getByRole('link', { name: 'Submissions' }))
			.toHaveAttribute('href', '/tasks/touche/submissions');
	});

	it('switches the team on the open section, dropping its selection', async () => {
		router.page.route.id = '/tasks/[id]/submissions/[team]/code';
		router.page.params = { team: 'team-a' };
		goto.mockClear();
		await render(TaskTabs, { taskId: 'touche', submissions: true, teams: ['team-a', 'team-b'] });

		await page.getByRole('button', { name: 'Submissions' }).click();
		await page.getByRole('button', { name: 'team-b' }).click();

		expect(goto).toHaveBeenCalledWith('/tasks/touche/submissions/team-b/code', {
			replaceState: false
		});
		router.page.params = {};
	});

	it('adds Admin for those who administer the task', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, { taskId: 'touche', admin: true });

		const admin = page.getByRole('link', { name: 'Admin' });
		await expect.element(admin).toHaveAttribute('href', '/tasks/touche/admin');
		await expect.element(admin).not.toHaveAttribute('aria-current');
	});

	it('adds Papers with their number for a task of an event', async () => {
		router.page.route.id = '/tasks/[id]/papers';
		await render(TaskTabs, { taskId: 'touche', paperCount: 28 });

		const papers = page.getByRole('link', { name: 'Papers 28' });
		await expect.element(papers).toHaveAttribute('href', '/tasks/touche/papers');
		await expect.element(papers).toHaveAttribute('aria-current', 'page');
	});

	it('marks Admin as the current view in every admin section', async () => {
		router.page.route.id = '/tasks/[id]/admin/datasets';
		await render(TaskTabs, { taskId: 'touche', admin: true });

		await expect
			.element(page.getByRole('link', { name: 'Admin' }))
			.toHaveAttribute('aria-current', 'page');
		await expect
			.element(page.getByRole('link', { name: 'Evaluations' }))
			.not.toHaveAttribute('aria-current');
	});

	it('adds Submissions for team members', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, { taskId: 'touche', submissions: true });

		await expect
			.element(page.getByRole('link', { name: 'Submissions' }))
			.toHaveAttribute('href', '/tasks/touche/submissions');
	});

	it('keeps Submissions on its pages while the access is checked again', async () => {
		router.page.route.id = '/tasks/[id]/submissions/jobs';
		await render(TaskTabs, { taskId: 'touche', submissions: false });

		await expect
			.element(page.getByRole('link', { name: 'Submissions' }))
			.toHaveAttribute('aria-current', 'page');
	});
});
