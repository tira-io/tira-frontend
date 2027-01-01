import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { createLegacySoftwareReviewService } from './legacy-software-review-service.ts';

const REVIEW = {
	id: '3f0c8f0e-6d0e-4a55-9f51-0d8d0a3d2b11',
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
		const fetch = fakeFetch(() =>
			json({ status: 0, context: { reviews: [REVIEW, { title: 'no id' }] } })
		);
		const reviews = await createLegacySoftwareReviewService({
			baseUrl: TEST_BASE_URL,
			fetch
		}).list('17');

		expect(fetch.paths()).toEqual(['/v1/admin/docker-software-automatic-reviews/17']);
		expect(reviews).toEqual([
			{
				id: '3f0c8f0e-6d0e-4a55-9f51-0d8d0a3d2b11',
				title: 'Review',
				verdict: 'needs_human_review',
				comment: 'Looks odd',
				details: { model: 'm', score: '3' },
				reviewer: 'bot',
				reviewedAt: '2025-09-01T08:30:00Z'
			}
		]);
	});

	it('reads and writes the human review', async () => {
		const stored = { code_review: 'approved', execution_review: 'pending', comment: 'ok' };
		const fetch = fakeFetch((url) =>
			url.pathname === '/api/role' ? json({ csrf: 'token' }) : json({ status: 0, context: stored })
		);
		const service = createLegacySoftwareReviewService({ baseUrl: TEST_BASE_URL, fetch });

		expect(await service.getHumanReview('17')).toEqual({
			code: 'approved',
			execution: 'pending',
			comment: 'ok'
		});
		await service.setHumanReview('17', { code: 'approved', execution: 'rejected', comment: 'x' });

		expect(fetch.paths()).toContain('/v1/admin/docker-software-review/17');
		const put = fetch.requests.find((request) => request.method === 'PUT');
		expect(JSON.parse(String(put?.body))).toEqual({
			code_review: 'approved',
			execution_review: 'rejected',
			comment: 'x'
		});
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
