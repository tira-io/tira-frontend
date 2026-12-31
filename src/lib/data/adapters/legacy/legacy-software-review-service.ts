/**
 * `SoftwareReviewService` for the current TIRA API (`/v1/admin/docker-software-automatic-reviews`).
 * The endpoints answer in the legacy envelope and for TIRA admins only; the ZIP is fetched with the
 * access token because a plain link would not send it.
 */
import { DataSourceError, kindForStatus } from '../../errors.ts';
import { buildUrl, type ApiOptions } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import type { SoftwareReview } from '../../model.ts';
import type { SoftwareReviewService } from '../../software-review-service.ts';
import { createLegacyWriteClient } from './write-client.ts';

const REVIEWS = '/v1/admin/docker-software-automatic-reviews/';

export function createLegacySoftwareReviewService(api: ApiOptions): SoftwareReviewService {
	const { http, successEnvelope } = createLegacyWriteClient(api);

	return {
		async list(softwareId) {
			const { envelope, label } = successEnvelope(
				await http.get(`${REVIEWS}${encodeURIComponent(softwareId)}`)
			);
			const reviews = envelope.context?.array('reviews', (item) => item) ?? [];
			return skipInvalid(
				reviews,
				(item, path) => toReview(JsonObject.from(item, path)),
				`${label}: context.reviews`
			);
		},

		async download(softwareId, reviewId) {
			const url = buildUrl(
				api.baseUrl,
				`${REVIEWS}${encodeURIComponent(softwareId)}/${encodeURIComponent(reviewId)}/archive`
			);
			const token = api.accessToken?.current();
			const response = await api.fetch(url, {
				credentials: api.credentials,
				headers: token ? { Authorization: `Bearer ${token}` } : {}
			});
			if (!response.ok) {
				throw new DataSourceError(
					kindForStatus(response.status),
					`GET ${url}: HTTP ${response.status}`,
					{ status: response.status }
				);
			}
			return response.blob();
		}
	};
}

function toReview(json: JsonObject): SoftwareReview {
	const verdict = json.nonEmptyString('verdict');
	const details = json.raw('details');
	return {
		id: String(json.count('id')),
		title: json.string('title'),
		verdict: verdict === 'no_concerns' ? 'no_concerns' : 'needs_human_review',
		comment: json.optionalString('comment') ?? '',
		details:
			typeof details === 'object' && details !== null && !Array.isArray(details)
				? Object.fromEntries(
						Object.entries(details).map(([key, value]) => [
							key,
							typeof value === 'string' ? value : JSON.stringify(value)
						])
					)
				: {},
		reviewer: json.optionalString('uploader_id') ?? '',
		reviewedAt: json.optionalString('review_date') ?? ''
	};
}
