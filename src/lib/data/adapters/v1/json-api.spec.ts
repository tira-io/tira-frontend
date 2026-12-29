import { describe, expect, it, vi } from 'vitest';
import { fakeFetch, TEST_BASE_URL } from '../../internal/testing.ts';
import { createJsonApiClient, fetchCollection, fetchResource } from './json-api.ts';
import { jsonApi, notFound, organization, page, task, tokenStore } from './testing.ts';

const client = (fetch: ReturnType<typeof fakeFetch>, token?: string) =>
	createJsonApiClient({ baseUrl: TEST_BASE_URL, fetch, accessToken: tokenStore(token) });

describe('fetchResource', () => {
	it('decodes a resource and what it is related to', async () => {
		const fetch = fakeFetch(() =>
			jsonApi({ data: task('a'), included: [organization('touche', 'Touché')] })
		);
		const resource = await fetchResource(client(fetch), '/v1/tasks/a');
		expect(resource?.id).toBe('a');
		expect(resource?.attributes.nonEmptyString('name')).toBe('Task a');
		expect(resource?.related('organizer')?.id).toBe('touche');
		expect(resource?.related('missing')).toBeUndefined();
	});

	it('is undefined for 404 and rejects a document without data', async () => {
		expect(await fetchResource(client(fakeFetch(notFound)), '/v1/tasks/a')).toBeUndefined();
		await expect(
			fetchResource(client(fakeFetch(() => jsonApi({}))), '/v1/tasks/a')
		).rejects.toMatchObject({ kind: 'invalid-response' });
	});

	it('still reads public data with a token that has expired, and forgets the token', async () => {
		const accessToken = tokenStore('old');
		const fetch = fakeFetch((_, { headers }) =>
			headers.has('authorization') ? jsonApi({ errors: [] }, 401) : jsonApi({ data: task('a') })
		);
		const http = createJsonApiClient({ baseUrl: TEST_BASE_URL, fetch, accessToken });
		expect((await fetchResource(http, '/v1/tasks/a'))?.id).toBe('a');
		expect(accessToken.current()).toBeUndefined();
	});
});

describe('fetchCollection', () => {
	it('never sends the token to the host a link names', async () => {
		const fetch = fakeFetch((url) =>
			url.searchParams.has('page[offset]')
				? page([task('b')])
				: page([task('a')], { next: 'page%5Boffset%5D=100' })
		);
		const ids = await fetchCollection(client(fetch, 't1'), '/v1/tasks', {}, ({ id }) => id);

		expect(ids).toEqual(['a', 'b']);
		expect(fetch.requests.map(({ headers }) => headers.get('authorization'))).toEqual([
			'Bearer t1',
			'Bearer t1'
		]);
		expect(fetch.urls.every(({ origin }) => origin === TEST_BASE_URL)).toBe(true);
	});

	it('leaves out what cannot be converted', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetch = fakeFetch(() => page([task('a'), 'broken', { type: 'tasks' }]));
		expect(await fetchCollection(client(fetch), '/v1/tasks', {}, ({ id }) => id)).toEqual(['a']);
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});
});
