import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TeamRuns } from '#lib/data/model.ts';
import SubmissionStatus from './SubmissionStatus.svelte';

const run = (review: 'valid' | 'invalid' | 'unreviewed', id: string) => ({ review, id });

function runs(...reviews: ('valid' | 'invalid' | 'unreviewed')[]) {
	return async () =>
		({
			measures: [],
			entries: reviews.map((review, index) => run(review, String(index)))
		}) as unknown as TeamRuns;
}

describe('SubmissionStatus.svelte', () => {
	it('explains the next steps and shows both badges as succeeded', async () => {
		const onedit = vi.fn();
		await render(SubmissionStatus, {
			name: 'code-baseline',
			taskName: 'Touché',
			released: true,
			human: { code: 'approved', execution: 'pending', comment: 'Looks **good** so far.' },
			onedit,
			runs: runs('valid', 'valid')
		});

		await expect
			.element(page.getByRole('heading', { name: 'Status of Submission code-baseline' }))
			.toBeVisible();
		await expect.element(page.getByText('good', { exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'edit the meta data' }).click();
		expect(onedit).toHaveBeenCalledOnce();
		await expect.element(page.getByTestId('review-badge')).toHaveTextContent('Succeeded');
		await expect.element(page.getByTestId('execution-badge')).toHaveTextContent('Succeeded');
		await expect.element(page.getByText('2 times')).toBeVisible();
		await expect.element(page.getByTestId('verdict-badge')).toHaveTextContent('Valid Submission');
	});

	it('keeps the review under review until it is released and flags invalid runs', async () => {
		await render(SubmissionStatus, {
			name: 'code-baseline',
			taskName: 'Touché',
			released: false,
			onedit: () => {},
			runs: runs('valid', 'invalid', 'unreviewed')
		});

		await expect.element(page.getByTestId('review-badge')).toHaveTextContent('Under review');
		await expect.element(page.getByTestId('execution-badge')).toHaveTextContent('Problems found');
		await expect.element(page.getByTestId('verdict-badge')).toHaveTextContent('Potential Problems');
	});
});

describe('SubmissionStatus.svelte without an organizer review', () => {
	it('tells what the organizers will do, with a link to them', async () => {
		await render(SubmissionStatus, {
			name: 'code-baseline',
			taskName: 'Touché',
			released: false,
			human: { code: 'pending', execution: 'pending', comment: '' },
			organizer: { id: 'touche', name: 'Touché Team' },
			onedit: () => {},
			runs: runs()
		});

		await expect
			.element(page.getByRole('link', { name: 'Touché Team' }))
			.toHaveAttribute('href', 'https://forum.tira.io/g/tira_org_touche');
		await expect.element(page.getByText(/between 1 to 3 days/)).toBeVisible();
		await expect.element(page.getByTestId('verdict-badge')).toHaveTextContent('In Progress');
	});
});
