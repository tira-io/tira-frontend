import type { HumanReview, SoftwareId, SoftwareReview } from './model.ts';

/**
 * The automatic reviews (e.g. by an LLM agent) and the human review of a software, which only TIRA admins
 * may read and write.
 * Every method rejects with a `DataSourceError` (`forbidden` for everyone else).
 *
 * Implemented once per backend (legacy API, demo), selected with `getSoftwareReviewService()`.
 */
export interface SoftwareReviewService {
	/** The reviews of the software, the newest first. */
	list(softwareId: SoftwareId): Promise<SoftwareReview[]>;

	/** The ZIP with the complete review. */
	download(softwareId: SoftwareId, reviewId: string): Promise<Blob>;

	/** The decisions of a human; all `pending` if nobody reviewed the software yet. */
	getHumanReview(softwareId: SoftwareId): Promise<HumanReview>;

	/** Records the decisions of a human, replacing the earlier ones; resolves with what is stored. */
	setHumanReview(softwareId: SoftwareId, review: HumanReview): Promise<HumanReview>;
}
