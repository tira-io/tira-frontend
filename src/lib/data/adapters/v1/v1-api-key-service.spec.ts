import { describe, expect, it } from 'vitest';
import { ApiKeyFieldError, type NewApiKey } from '../../api-key-service.ts';
import { fakeFetch, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import { jsonApi, page, tokenStore } from './testing.ts';
import { createV1ApiKeyService } from './v1-api-key-service.ts';

const key = (id: string, attributes: object = {}) => ({
	type: 'tokens',
	id,
	attributes: {
		name: `Key ${id}`,
		scopes: ['tasks:read'],
		groups: [],
		limitedTo: null,
		current: false,
		createdAt: '2026-01-01T10:00:00Z',
		expiresAt: '2026-06-01T10:00:00Z',
		...attributes
	}
});

const session = (id: string, current = false) =>
	key(id, { name: 'Login', scopes: ['*'], groups: null, current });

type Answers = Record<string, (request: RecordedRequest) => Response | Promise<Response>>;

function service(answers: Answers) {
	const fetch = fakeFetch((url, request) => answers[`${request.method} ${url.pathname}`](request));
	const accessToken = tokenStore('t1');
	return { fetch, api: createV1ApiKeyService({ baseUrl: TEST_BASE_URL, fetch, accessToken }) };
}

const NEW_KEY: NewApiKey = {
	name: 'CI',
	scopes: ['tasks:read', 'tasks:write'],
	groups: ['tira_org_webis'],
	limitedTo: ['organizations/webis'],
	expiresAt: '2026-12-31T00:00:00.000Z'
};

describe('listing', () => {
	it('tells keys from sessions and marks the current session', async () => {
		const { api, fetch } = service({
			'GET /v1/tokens': () =>
				page([
					key('1', { groups: ['tira_org_webis'], limitedTo: ['tasks/touche'] }),
					session('2', true),
					session('3')
				])
		});

		expect(await api.list()).toEqual([
			{
				id: '1',
				name: 'Key 1',
				scopes: ['tasks:read'],
				groups: ['tira_org_webis'],
				limitedTo: ['tasks/touche'],
				createdAt: '2026-01-01T10:00:00Z',
				expiresAt: '2026-06-01T10:00:00Z',
				kind: 'key',
				current: false
			},
			expect.objectContaining({ id: '2', kind: 'session', current: true, groups: undefined }),
			expect.objectContaining({ id: '3', kind: 'session', current: false })
		]);
		expect(fetch.requests[0].headers.get('authorization')).toBe('Bearer t1');
		expect(fetch.requests[0].credentials).toBe('omit');
	});

	it('has no limits and no groups for a key without them', async () => {
		const { api } = service({
			'GET /v1/tokens': () => page([key('1', { groups: [], limitedTo: null })])
		});
		expect(await api.list()).toMatchObject([{ groups: [], limitedTo: undefined }]);
	});

	it('reads all pages', async () => {
		const { api, fetch } = service({
			'GET /v1/tokens': ({ url }) =>
				url.searchParams.get('page[offset]')
					? page([key('2')])
					: page([key('1')], { next: 'page%5Boffset%5D=100&page%5Blimit%5D=100' })
		});

		expect((await api.list()).map(({ id }) => id)).toEqual(['1', '2']);
		expect(fetch.requests).toHaveLength(2);
	});

	it('fails for a guest', async () => {
		const { api } = service({ 'GET /v1/tokens': () => jsonApi({ errors: [] }, 401) });
		await expect(api.list()).rejects.toMatchObject({ kind: 'unauthorized' });
	});
});

describe('creating', () => {
	const created = (attributes: object = {}) =>
		jsonApi({ data: key('9', { name: 'CI', key: 'tira_secret', ...attributes }) }, 201);

	it('sends the key as JSON:API and returns the secret once', async () => {
		const { api, fetch } = service({ 'POST /v1/tokens': () => created() });

		const result = await api.create(NEW_KEY);

		expect(result).toMatchObject({ id: '9', name: 'CI', key: 'tira_secret', kind: 'key' });
		const [request] = fetch.requests;
		expect(request.headers.get('content-type')).toBe('application/vnd.api+json');
		expect(request.headers.get('authorization')).toBe('Bearer t1');
		expect(JSON.parse(String(request.body))).toEqual({
			data: {
				type: 'tokens',
				attributes: {
					name: 'CI',
					scopes: ['tasks:read', 'tasks:write'],
					groups: ['tira_org_webis'],
					limitedTo: ['organizations/webis'],
					expiresAt: '2026-12-31T00:00:00.000Z'
				}
			}
		});
	});

	it('sends no groups and no limits unless they are chosen', async () => {
		const { api, fetch } = service({ 'POST /v1/tokens': () => created() });

		await api.create({ name: 'CI', scopes: ['tasks:read'], limitedTo: [], expiresAt: 'x' });

		expect(JSON.parse(String(fetch.requests[0].body)).data.attributes).toEqual({
			name: 'CI',
			scopes: ['tasks:read'],
			expiresAt: 'x'
		});
	});

	it('does not list the secret again', async () => {
		const { api } = service({
			'POST /v1/tokens': () => created(),
			'GET /v1/tokens': () => page([key('9')])
		});
		await api.create(NEW_KEY);

		expect((await api.list())[0]).not.toHaveProperty('key');
	});

	it('names the fields that the backend refuses', async () => {
		const { api } = service({
			'POST /v1/tokens': () =>
				jsonApi(
					{
						errors: [
							{
								detail: 'Choose a time in the future.',
								source: { pointer: '/data/attributes/expiresAt' }
							},
							{ detail: 'Not a valid choice.', source: { pointer: '/data/attributes/scopes/0' } },
							{
								detail: 'You do not belong to: admins.',
								source: { pointer: '/data/attributes/groups' }
							},
							{ detail: 'Second.', source: { pointer: '/data/attributes/groups' } },
							{ detail: 'Elsewhere.', source: { pointer: '/data/relationships/x' } }
						]
					},
					400
				)
		});

		const failure = await api.create(NEW_KEY).catch((reason: unknown) => reason);

		expect(failure).toBeInstanceOf(ApiKeyFieldError);
		expect((failure as ApiKeyFieldError).fields).toEqual({
			expiresAt: 'Choose a time in the future.',
			scopes: 'Not a valid choice.',
			groups: 'You do not belong to: admins.'
		});
	});

	it.each([
		[400, 'unexpected-status'],
		[401, 'unauthorized'],
		[403, 'forbidden'],
		[503, 'server']
	])('fails with the kind of HTTP %i if no field is to blame', async (status, kind) => {
		const { api } = service({ 'POST /v1/tokens': () => jsonApi({ errors: [] }, status) });
		await expect(api.create(NEW_KEY)).rejects.toMatchObject({ kind, status });
	});

	it('rejects a response without a secret', async () => {
		const { api } = service({
			'POST /v1/tokens': () => jsonApi({ data: key('9') }, 201)
		});
		await expect(api.create(NEW_KEY)).rejects.toMatchObject({ kind: 'invalid-response' });
	});
});

describe('revoking', () => {
	it('deletes the token', async () => {
		const { api, fetch } = service({
			'DELETE /v1/tokens/7': () => new Response(null, { status: 204 })
		});

		await api.revoke('7');

		expect(fetch.requests[0].method).toBe('DELETE');
	});

	it('quotes the ID', async () => {
		const { api, fetch } = service({
			'DELETE /v1/tokens/a%2Fb': () => new Response(null, { status: 204 })
		});
		await api.revoke('a/b');
		expect(fetch.requests[0].url.pathname).toBe('/v1/tokens/a%2Fb');
	});

	it('counts a token that is gone as revoked', async () => {
		const { api } = service({ 'DELETE /v1/tokens/7': () => jsonApi({ errors: [] }, 404) });
		await expect(api.revoke('7')).resolves.toBeUndefined();
	});

	it.each([
		[401, 'unauthorized'],
		[403, 'forbidden'],
		[503, 'server']
	])('fails with HTTP %i', async (status, kind) => {
		const { api } = service({ 'DELETE /v1/tokens/7': () => jsonApi({ errors: [] }, status) });
		await expect(api.revoke('7')).rejects.toMatchObject({ kind });
	});
});
