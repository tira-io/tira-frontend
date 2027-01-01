import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createDemoSoftwareReviewService } from '#lib/data/adapters/file/demo-software-review-service.ts';
import SoftwareReviews from './SoftwareReviews.svelte';

vi.mock('#lib/data/index.ts', () => ({
	getSoftwareReviewService: async () => createDemoSoftwareReviewService()
}));

describe('SoftwareReviews.svelte', () => {
	it('shows the verdicts and comments of the reviews', async () => {
		await render(SoftwareReviews, { softwareId: '1' });

		await page.getByText('2 Automatic Reviews').click();
		await expect.element(page.getByText('Needs human review')).toBeVisible();
		await expect.element(page.getByText('No concerns')).toBeVisible();
		await expect.element(page.getByText(/downloads a script/)).toBeVisible();
	});
});
