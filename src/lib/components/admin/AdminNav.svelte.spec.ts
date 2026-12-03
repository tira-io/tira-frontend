import type { ResolvedPathname } from '$app/types';
import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { rateReview, schedule, settings } from '../icons/icons.ts';
import AdminNav, { type AdminNavItem } from './AdminNav.svelte';

const item = (label: string, rest: Partial<AdminNavItem> = {}): AdminNavItem => ({
	label,
	icon: settings,
	href: `/tasks/t/admin/${label.toLowerCase()}` as ResolvedPathname,
	current: false,
	count: null,
	...rest
});

function show(items: AdminNavItem[]) {
	return render(AdminNav, { groups: [{ title: 'Monitor', items }] });
}

describe('AdminNav.svelte', () => {
	it('names the group of its links', async () => {
		await show([item('Teams')]);

		await expect.element(page.getByRole('list', { name: 'Monitor' })).toBeVisible();
	});

	it('marks the current section', async () => {
		await show([item('Teams', { current: true }), item('Jobs')]);

		await expect
			.element(page.getByRole('link', { name: 'Teams' }))
			.toHaveAttribute('aria-current', 'page');
		await expect
			.element(page.getByRole('link', { name: 'Jobs' }))
			.not.toHaveAttribute('aria-current');
	});

	it('tints a count that asks for action, and says what it counts', async () => {
		const { container } = await show([
			item('Reviews', {
				icon: rateReview,
				count: 12,
				attention: true,
				countLabel: 'runs to review'
			}),
			item('Jobs', { icon: schedule, count: 0, attention: true, countLabel: 'jobs running' }),
			item('Teams', { count: 9, countLabel: 'teams' })
		]);

		await expect
			.element(page.getByRole('link', { name: 'Reviews (12 runs to review)' }))
			.toBeVisible();
		const tinted = [...container.querySelectorAll('.count.attention')].map((e) => e.textContent);
		expect(tinted).toEqual(['12']);
	});

	it('shows a placeholder while a count loads, and nothing for a section without one', async () => {
		const { container } = await show([item('Teams', { count: undefined }), item('Datasets')]);

		await expect.element(page.getByRole('link', { name: 'Datasets' })).toBeVisible();
		expect(container.querySelectorAll('.count.loading')).toHaveLength(1);
		expect(container.querySelectorAll('.count:not(.loading)')).toHaveLength(0);
	});
});
