/**
 * Playwright fixtures for the end-to-end tests. `page.goto` waits until the app is hydrated, so a
 * test never clicks or types before Svelte has attached its event handlers.
 */
import { test as base, type Page } from '@playwright/test';

export { expect } from '@playwright/test';

/** Set by the root layout once everything is mounted. */
export async function waitForHydration(page: Page) {
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
}

export const test = base.extend({
	page: async ({ page }, use) => {
		const goto = page.goto.bind(page);
		page.goto = async (...args) => {
			const response = await goto(...args);
			await waitForHydration(page);
			return response;
		};
		await use(page);
	}
});
