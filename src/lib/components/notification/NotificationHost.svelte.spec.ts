import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import NotificationHost from './NotificationHost.svelte';
import {
	MAX_NOTIFICATIONS,
	notifications,
	notify,
	AUTO_DISMISS_MS
} from './notifications.svelte.ts';

/**
 * Moves the real pointer to the top left corner. Earlier test files can leave it in the lower right,
 * where the toasts appear, and a toast under the pointer pauses its countdown.
 */
beforeEach(async () => {
	const corner = document.createElement('div');
	corner.style.cssText =
		'position: fixed; top: 0; left: 0; z-index: 2147483647; width: 40px; height: 40px; background: white;';
	document.body.append(corner);
	await userEvent.hover(corner);
	corner.remove();
});

afterEach(() => {
	notifications.clear();
	vi.useRealTimers();
});

describe('NotificationHost.svelte', () => {
	it('shows a success as a status and an error as an alert', async () => {
		await render(NotificationHost);

		notify.success({ title: 'Submission uploaded', description: 'software3 is queued.' });
		notify.error({ title: 'Push failed' });

		await expect.element(page.getByRole('status')).toMatchTextContent('Submission uploaded');
		await expect.element(page.getByRole('status')).toMatchTextContent('software3 is queued.');
		await expect.element(page.getByRole('alert')).toMatchTextContent('Push failed');
	});

	it('shows an info as a status and closes it by itself', async () => {
		vi.useFakeTimers();
		await render(NotificationHost);

		notify.info({ title: 'Not implemented yet' });
		await expect.element(page.getByRole('status')).toMatchTextContent('Not implemented yet');

		await vi.advanceTimersByTimeAsync(AUTO_DISMISS_MS + 1000);
		expect(notifications.items).toEqual([]);
	});

	it('closes a notification with its dismiss button', async () => {
		await render(NotificationHost);
		notify.error({ title: 'Push failed' });

		await page.getByRole('button', { name: 'Dismiss notification' }).click();

		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('closes a success by itself but keeps an error', async () => {
		vi.useFakeTimers();
		await render(NotificationHost);
		notify.success({ title: 'Done' });
		notify.error({ title: 'Failed' });

		await vi.advanceTimersByTimeAsync(AUTO_DISMISS_MS + 1000);

		expect(notifications.items.map((item) => item.kind)).toEqual(['error']);
	});

	it('shows no more than the newest few', async () => {
		await render(NotificationHost);

		for (let index = 1; index <= MAX_NOTIFICATIONS + 2; index += 1) {
			notify.error({ title: `Error ${index}` });
		}

		expect(notifications.items.map((item) => item.title)).toEqual([
			'Error 3',
			'Error 4',
			'Error 5'
		]);
	});

	it('keeps a success while the pointer rests on it', async () => {
		vi.useFakeTimers();
		await render(NotificationHost);
		notify.success({ title: 'Done' });
		await page.getByRole('status').hover();

		await vi.advanceTimersByTimeAsync(AUTO_DISMISS_MS * 2);

		expect(notifications.items).toHaveLength(1);
	});
});
