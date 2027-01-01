/**
 * `SoftwareReviewService` for the file data source: every software has the same two reviews, so the
 * Review section can be tried without a backend.
 */
import type { HumanReview, SoftwareReview } from '../../model.ts';
import type { SoftwareReviewService } from '../../software-review-service.ts';

const REVIEWS: readonly SoftwareReview[] = [
	{
		id: 'demo-review-2',
		title: 'Automatic review by Copilot CLI',
		verdict: 'no_concerns',
		comment: 'The code only reads the input and writes the run file. No network access is needed.',
		details: { model: 'claude-sonnet-5.5', agent: 'tira-cli review-software' },
		reviewer: 'tira-reviewer',
		reviewedAt: '2025-09-02T10:15:00Z'
	},
	{
		id: 'demo-review-1',
		title: 'Automatic review by Copilot CLI',
		verdict: 'needs_human_review',
		comment: 'The Dockerfile downloads a script during the build, please check its source.',
		details: { model: 'claude-sonnet-5.5', agent: 'tira-cli review-software' },
		reviewer: 'tira-reviewer',
		reviewedAt: '2025-09-01T08:30:00Z'
	}
];

export function createDemoSoftwareReviewService(): SoftwareReviewService {
	let human: HumanReview = { code: 'pending', execution: 'pending', comment: '' };
	return {
		async list() {
			return [...REVIEWS];
		},

		async download(_softwareId, reviewId) {
			return new Blob([`Demo review ${reviewId}\n`], { type: 'application/zip' });
		},

		async getHumanReview() {
			return human;
		},

		async setHumanReview(_softwareId, review) {
			human = review;
			return human;
		}
	};
}
