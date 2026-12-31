import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { createLegacySoftwareReviewService } from './legacy-software-review-service.ts';

const REVIEW = {
	id: 7,
	docker_software_id: 17,
	title: 'Review',
	verdict: 'needs_human_review',
	comment: 'Looks odd',
	details: { model: 'm', score: 3 },
	uploader_id: 'bot',
	review_date: '2025-09-01T08:30:00Z'
};

describe('legacy software review service', () => {
	it('lists the reviews of a software', async () => {
		const fetch = fakeFetch(() => json({ status: 0, context: { reviews: [REVIEW, { id: 1 }] } }));
		const reviews = await createLegacySoftwareReviewService({
			baseUrl: TEST_BASE_URL,
			fetch
		}).list('17');

		expect(fetch.paths()).toEqual(['/v1/admin/docker-software-automatic-reviews/17']);
		expect(reviews).toEqual([
			{
				id: '7',
				title: 'Review',
				verdict: 'needs_human_review',
				comment: 'Looks odd',
				details: { model: 'm', score: '3' },
				reviewer: 'bot',
				reviewedAt: '2025-09-01T08:30:00Z'
			}
		]);
	});

	it('reports a missing permission as forbidden', async () => {
		const fetch = fakeFetch(() => json({ detail: 'no' }, 403));
		const error = await createLegacySoftwareReviewService({ baseUrl: TEST_BASE_URL, fetch })
			.list('17')
			.catch((reason: unknown) => reason);

		expect(error).toBeInstanceOf(DataSourceError);
		expect((error as DataSourceError).kind).toBe('forbidden');
	});
});
