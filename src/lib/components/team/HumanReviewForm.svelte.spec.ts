import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createDemoSoftwareReviewService } from '#lib/data/adapters/file/demo-software-review-service.ts';
import HumanReviewForm from './HumanReviewForm.svelte';

const service = createDemoSoftwareReviewService();

vi.mock('#lib/data/index.ts', () => ({
	getSoftwareReviewService: async () => service
}));

describe('HumanReviewForm.svelte', () => {
	it('is empty without a review and shows the stored one when opened', async () => {
		await service.setHumanReview('2', { code: 'pending', execution: 'pending', comment: '' });
		await render(HumanReviewForm, { softwareId: '2' });
		await page.getByText(/Add review for the Submission/).click();
		await expect.element(page.getByLabelText('Comment for the team')).toHaveValue('');

		await service.setHumanReview('2', { code: 'approved', execution: 'pending', comment: 'Fine' });
		await page.getByText(/Add review for the Submission/).click();
		await page.getByText(/Add review for the Submission/).click();
		await expect.element(page.getByLabelText('Comment for the team')).toHaveValue('Fine');
		await expect.element(page.getByLabelText('Code review')).toHaveValue('approved');
	});

	it('saves the decisions and reports what was stored', async () => {
		const onsaved = vi.fn();
		await render(HumanReviewForm, { softwareId: '1', onsaved });

		await page.getByText(/Add review for the Submission/).click();
		await page.getByLabelText('Code review').selectOptions('approved');
		await page.getByLabelText('Execution review').selectOptions('rejected');
		await page.getByLabelText('Comment for the team').fill('Please remove the download.');
		await page.getByRole('button', { name: 'Save review' }).click();

		await vi.waitFor(() =>
			expect(onsaved).toHaveBeenCalledWith({
				code: 'approved',
				execution: 'rejected',
				comment: 'Please remove the download.'
			})
		);
	});
});
