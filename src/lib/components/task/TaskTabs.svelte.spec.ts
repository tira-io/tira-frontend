import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TaskTabs from './TaskTabs.svelte';

// The tests render the tabs without an app around them, so the current page is replaced.
const { router } = vi.hoisted(() => ({
	router: { page: { route: { id: '/tasks/[id]' as string | null }, params: {} } }
}));
vi.mock('$app/state', () => ({ page: router.page }));

describe('TaskTabs.svelte', () => {
	it('shows the three views without Admin by default', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, { taskId: 'touche' });

		await expect.element(page.getByRole('link', { name: 'Leaderboard' })).toBeVisible();
		expect(page.getByRole('link').elements()).toHaveLength(3);
		expect(page.getByRole('link', { name: 'Admin' }).query()).toBeNull();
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
			.element(page.getByRole('link', { name: 'Leaderboard' }))
			.not.toHaveAttribute('aria-current');
	});

	it('adds Submissions for team members', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, { taskId: 'touche', submissions: true });

		await expect
			.element(page.getByRole('link', { name: 'Submissions' }))
			.toHaveAttribute('href', '/tasks/touche/submissions');
	});

	it('opens Submissions with a section the task accepts', async () => {
		router.page.route.id = '/tasks/[id]';
		await render(TaskTabs, {
			taskId: 'touche',
			submissions: true,
			submissionsRoute: '/tasks/[id]/submissions/uploads'
		});

		await expect
			.element(page.getByRole('link', { name: 'Submissions' }))
			.toHaveAttribute('href', '/tasks/touche/submissions/uploads');
	});

	it('keeps Submissions on its pages while the access is checked again', async () => {
		router.page.route.id = '/tasks/[id]/submissions/jobs';
		await render(TaskTabs, { taskId: 'touche', submissions: false });

		await expect
			.element(page.getByRole('link', { name: 'Submissions' }))
			.toHaveAttribute('aria-current', 'page');
	});
});
