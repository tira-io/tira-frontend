/**
 * Notifications: short messages in the lower right corner that report the result of an action.
 * Call `notify.success()` or `notify.error()` from anywhere on the client, e.g. in an event
 * handler; `NotificationHost`, mounted once in the root layout, shows them.
 *
 * ```ts
 * notify.success({ title: 'Submission uploaded', description: 'software3 is queued.' });
 * notify.info({ title: 'Creating tasks is not implemented yet.' });
 * notify.error({ title: 'Docker image could not be pushed', description: error.message });
 * ```
 *
 * Success and info close themselves after a few seconds; an error stays until the user closes it,
 * because it needs to be read and acted on. Only call this from the browser (event handlers, effects):
 * the center is shared by everything on the page, which is wrong during server rendering.
 */

export type NotificationKind = 'success' | 'info' | 'error';

export interface NotificationContent {
	/** What happened, in a few words. */
	readonly title: string;
	/** Details or what to do next. */
	readonly description?: string;
}

export interface Notification extends NotificationContent {
	readonly id: number;
	readonly kind: NotificationKind;
}

/** Older notifications are dropped beyond this, so a burst cannot cover the page. */
export const MAX_NOTIFICATIONS = 3;

/** How long a success or info stays, unless the user holds the pointer or focus on it. */
export const AUTO_DISMISS_MS = 6000;

class NotificationCenter {
	items: Notification[] = $state([]);
	#nextId = 0;

	success(content: NotificationContent): number {
		return this.#add('success', content);
	}

	info(content: NotificationContent): number {
		return this.#add('info', content);
	}

	error(content: NotificationContent): number {
		return this.#add('error', content);
	}

	dismiss(id: number) {
		this.items = this.items.filter((item) => item.id !== id);
	}

	/** Removes all notifications, e.g. between tests. */
	clear() {
		this.items = [];
	}

	#add(kind: NotificationKind, content: NotificationContent): number {
		const id = ++this.#nextId;
		this.items = [...this.items, { ...content, id, kind }].slice(-MAX_NOTIFICATIONS);
		return id;
	}
}

export const notifications = new NotificationCenter();

/**
 * Shows a notification. Unlike the methods of `notifications`, these can be passed on as
 * callbacks, e.g. `ondone={notify.success}`.
 */
export const notify = {
	success: (content: NotificationContent) => notifications.success(content),
	info: (content: NotificationContent) => notifications.info(content),
	error: (content: NotificationContent) => notifications.error(content)
};
