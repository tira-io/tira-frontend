import { describe, expect, it } from 'vitest';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { createV1AdminService } from './v1-admin-service.ts';

describe('v1 admin service', () => {
	it('uses the legacy endpoints on the same base URL', async () => {
		const fetch = fakeFetch((url) =>
			url.pathname === '/api/role'
				? json({ status: 0, csrf: 'csrf-1' })
				: json({ status: 0, context: { task: { task_id: 't' }, count_of_missing_reviews: [] } })
		);
		const tira = createV1AdminService({ baseUrl: TEST_BASE_URL, fetch });

		await tira.getTaskSettings('t');
		await tira.listMissingReviews('t');
		await tira.deleteDataset('d');

		expect(fetch.urls.every((url) => url.origin === TEST_BASE_URL)).toBe(true);
		expect(fetch.paths()).toEqual([
			'/api/task/t',
			'/api/count-of-missing-reviews/t',
			'/tira-admin/delete-dataset/d'
		]);
		expect(tira.getDatasetDownloadUrl({ id: 'd', split: 'test' }, 'truths')).toBe(
			`${TEST_BASE_URL}/data-download/test/input-truth/d.zip`
		);
	});
});
