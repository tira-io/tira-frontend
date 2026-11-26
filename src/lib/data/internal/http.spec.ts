import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '../errors.ts';
import { assertOk, buildUrl, createHttpClient, csrfTokenFromCookie, expandPath } from './http.ts';
import { fakeFetch, json, TEST_BASE_URL } from './testing.ts';

describe('buildUrl', () => {
	it('joins base, path and query, leaving out undefined values', () => {
		expect(buildUrl('https://tira.io/', '/v1/tasks', { limit: 5, cursor: undefined })).toBe(
			'https://tira.io/v1/tasks?limit=5'
		);
		expect(buildUrl('', '/v1/datasets', { 'filter[taskId]': 'a b' })).toBe(
			'/v1/datasets?filter%5BtaskId%5D=a+b'
		);
	});
});

describe('expandPath', () => {
	it('fills and encodes path parameters', () => {
		expect(expandPath('/api/task/{task_id}', { task_id: 'a/b c' })).toBe('/api/task/a%2Fb%20c');
	});

	it('fails on a missing parameter', () => {
		expect(() => expandPath('/v1/tasks/{taskId}', {})).toThrow('taskId');
	});
});

describe('createHttpClient', () => {
	it('parses JSON, also when it is served as text/html', async () => {
		const fetch = fakeFetch(
			() => new Response('{"detail":"x"}', { headers: { 'content-type': 'text/html' } })
		);
		const response = await createHttpClient({ baseUrl: TEST_BASE_URL, fetch }).get('/x');
		expect(response.body).toEqual({ detail: 'x' });
	});

	it('keeps non-JSON bodies as text and empty bodies as undefined', async () => {
		const html = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch: fakeFetch(() => new Response('<html>', { headers: { 'content-type': 'text/html' } }))
		});
		expect((await html.get('/x')).body).toBe('<html>');

		const empty = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch: fakeFetch(() => new Response(null, { status: 204 }))
		});
		expect(await empty.get('/x')).toMatchObject({ status: 204, body: undefined });
	});

	it('reports broken JSON as an invalid response', async () => {
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch: fakeFetch(
				() => new Response('{broken', { headers: { 'content-type': 'application/json' } })
			)
		});
		await expect(client.get('/x')).rejects.toMatchObject({ kind: 'invalid-response' });
	});

	it('reports a failed request as a network error', async () => {
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch: async () => {
				throw new TypeError('Failed to fetch');
			}
		});
		await expect(client.get('/x')).rejects.toMatchObject({
			kind: 'network',
			message: expect.stringMatching(/^GET \/x: the request failed .*CORS.*certificate/)
		});
	});

	it('gives up after the timeout', async () => {
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			timeoutMs: 10,
			fetch: (_, init) =>
				new Promise((_, reject) =>
					init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
				)
		});
		await expect(client.get('/x')).rejects.toMatchObject({
			kind: 'network',
			message: expect.stringContaining('no response within')
		});
	});

	it('sends cookies only to the same origin unless told otherwise', async () => {
		const fetch = fakeFetch(() => json({}));
		await createHttpClient({ baseUrl: TEST_BASE_URL, fetch }).get('/x');
		await createHttpClient({ baseUrl: TEST_BASE_URL, fetch, credentials: 'include' }).get('/x');
		expect(fetch.requests.map((request) => request.credentials)).toEqual([
			'same-origin',
			'include'
		]);
	});

	it('sends the CSRF token with writes only, and lets explicit headers win', async () => {
		const fetch = fakeFetch(() => json({}));
		const client = createHttpClient({ baseUrl: TEST_BASE_URL, fetch, csrfToken: () => 'token' });
		await client.get('/x');
		await client.post('/x');
		await client.post('/x', { headers: { 'X-CSRFToken': 'explicit' } });
		expect(fetch.requests.map((request) => request.headers.get('x-csrftoken'))).toEqual([
			null,
			'token',
			'explicit'
		]);
	});
});

describe('csrfTokenFromCookie', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('reads and decodes the cookie', () => {
		vi.stubGlobal('document', { cookie: 'a=1; csrftoken=x%3Dy; b=2' });
		expect(csrfTokenFromCookie()).toBe('x=y');
	});

	it('is undefined without the cookie or outside the browser', () => {
		vi.stubGlobal('document', { cookie: 'a=1' });
		expect(csrfTokenFromCookie()).toBeUndefined();
		vi.stubGlobal('document', undefined);
		expect(csrfTokenFromCookie()).toBeUndefined();
	});
});

describe('assertOk', () => {
	it('maps the status to an error kind and adds the backend message', () => {
		const error = (() => {
			try {
				assertOk({ status: 403, body: { detail: 'No' }, label: 'GET /x' }, (body) =>
					typeof body === 'object' ? 'No' : undefined
				);
			} catch (caught) {
				return caught;
			}
		})();
		expect(error).toBeInstanceOf(DataSourceError);
		expect(error).toMatchObject({
			kind: 'forbidden',
			status: 403,
			message: 'GET /x: HTTP 403 – No'
		});
	});

	it('attaches the problem details and the request ID header', () => {
		expect(() =>
			assertOk({
				status: 404,
				body: { title: 'Not Found', detail: 'No task x' },
				label: 'GET /x',
				requestId: 'req-1'
			})
		).toThrow(
			expect.objectContaining({
				problem: { title: 'Not Found', detail: 'No task x', requestId: 'req-1' }
			})
		);
	});

	it('reads the X-Request-ID header', async () => {
		const fetch = fakeFetch(
			() => new Response(null, { status: 500, headers: { 'x-request-id': 'req-2' } })
		);
		const response = await createHttpClient({ baseUrl: TEST_BASE_URL, fetch }).get('/x');
		expect(response.requestId).toBe('req-2');
	});

	it('accepts 2xx', () => {
		expect(() => assertOk({ status: 204, body: undefined, label: 'GET /x' })).not.toThrow();
	});
});
