import type { SoftwareId, SoftwareReview } from './model.ts';

/**
 * The automatic reviews (e.g. by an LLM agent) of a software, which only TIRA admins may read.
 * Every method rejects with a `DataSourceError` (`forbidden` for everyone else).
 *
 * Implemented once per backend (legacy API, demo), selected with `getSoftwareReviewService()`.
 */
export interface SoftwareReviewService {
	/** The reviews of the software, the newest first. */
	list(softwareId: SoftwareId): Promise<SoftwareReview[]>;

	/** The ZIP with the complete review. */
	download(softwareId: SoftwareId, reviewId: string): Promise<Blob>;
}
