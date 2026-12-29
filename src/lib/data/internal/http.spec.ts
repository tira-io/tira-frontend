import { describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '../errors.ts';
import { createAccessTokenStore } from './access-token.ts';
import { assertOk, buildUrl, createHttpClient, expandPath, isCsrfFailure } from './http.ts';
import { resettableOnce } from './once.ts';
import { fakeFetch, json, memoryStorage, TEST_BASE_URL } from './testing.ts';

describe('buildUrl', () => {
	it('joins base, path and query, leaving out undefined values', () => {
		expect(buildUrl('https://tira.io/', '/v1/tasks', { limit: 5, offset: undefined })).toBe(
			'https://tira.io/v1/tasks?limit=5'
		);
		expect(buildUrl('', '/v1/datasets', { 'filter[task]': 'a b' })).toBe(
			'/v1/datasets?filter%5Btask%5D=a+b'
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
		const load = vi.fn(async () => 'token');
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			csrfToken: resettableOnce(load)
		});
		await client.get('/x');
		await client.post('/x');
		await client.post('/x', { headers: { 'X-CSRFToken': 'explicit' } });
		expect(fetch.requests.map((request) => request.headers.get('x-csrftoken'))).toEqual([
			null,
			'token',
			'explicit'
		]);
		expect(load).toHaveBeenCalledOnce();
	});

	it('sends DELETE with the CSRF token', async () => {
		const fetch = fakeFetch(() => new Response(null, { status: 204 }));
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			credentials: 'include',
			csrfToken: resettableOnce(async () => 'token')
		});

		const deleted = await client.delete('/runs/1');

		const [remove] = fetch.requests;
		expect(remove).toMatchObject({ method: 'DELETE', credentials: 'include' });
		expect(remove.headers.get('x-csrftoken')).toBe('token');
		expect(remove.body).toBeUndefined();
		expect(deleted).toMatchObject({ status: 204, label: 'DELETE /runs/1', body: undefined });
	});

	it('asks for JSON and sends it, in the media type of the API', async () => {
		const fetch = fakeFetch(() => json({}));
		await createHttpClient({ baseUrl: TEST_BASE_URL, fetch }).post('/x', { body: { a: 1 } });
		await createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			mediaType: 'application/vnd.api+json'
		}).post('/x', { body: { a: 1 } });

		expect(
			fetch.requests.map(({ headers }) => [headers.get('accept'), headers.get('content-type')])
		).toEqual([
			['application/json', 'application/json'],
			['application/vnd.api+json', 'application/vnd.api+json']
		]);
		expect(JSON.parse(String(fetch.requests[0].body))).toEqual({ a: 1 });
	});

	it('loads the token again and repeats the request once if the backend refuses it', async () => {
		let issued = 0;
		const fetch = fakeFetch((_url, request) =>
			request.headers.get('x-csrftoken') === 'token-2'
				? json({ ok: true })
				: new Response('CSRF verification failed. Request aborted.', { status: 403 })
		);
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			csrfToken: resettableOnce(async () => `token-${++issued}`)
		});
		const form = new FormData();
		form.set('file', new Blob(['run']));
		expect(await client.post('/x', { body: form })).toMatchObject({ status: 200 });
		expect(fetch.requests.map((request) => request.headers.get('x-csrftoken'))).toEqual([
			'token-1',
			'token-2'
		]);
		expect(fetch.requests[1]?.body).toBe(form);
	});

	it('repeats a refused request only once', async () => {
		const fetch = fakeFetch(() => json({ detail: 'CSRF Failed: CSRF token missing.' }, 403));
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			csrfToken: resettableOnce(async () => 'token')
		});
		expect(await client.post('/x')).toMatchObject({ status: 403 });
		expect(fetch.requests).toHaveLength(2);
	});

	it('does not repeat other 403s or requests without a token', async () => {
		const fetch = fakeFetch(() => json({ detail: 'You do not have permission.' }, 403));
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			csrfToken: resettableOnce(async () => 'token')
		});
		await client.post('/x');
		const plain = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch: fakeFetch(() => json({ detail: 'CSRF Failed' }, 403))
		});
		await plain.post('/x');
		expect(fetch.requests).toHaveLength(1);
	});

	it('rejects a write if the token cannot be loaded, without sending it', async () => {
		const fetch = fakeFetch(() => json({}));
		const client = createHttpClient({
			baseUrl: TEST_BASE_URL,
			fetch,
			csrfToken: resettableOnce(() => Promise.reject(new Error('offline')))
		});
		await expect(client.post('/x')).rejects.toThrow('offline');
		expect(fetch.requests).toHaveLength(0);
	});
});

describe('the access token', () => {
	/** An API that only knows the token `valid` and, like v1, refuses others even for public data. */
	const api = () =>
		fakeFetch((_, { headers }) => {
			const authorization = headers.get('authorization');
			return authorization === null || authorization === 'Bearer valid'
				? json({ guest: authorization === null })
				: json({ errors: [{ detail: 'The token is invalid or has expired.' }] }, 401);
		});

	function signedInWith(token: string) {
		const accessToken = createAccessTokenStore(memoryStorage());
		accessToken.save(token, 60);
		return accessToken;
	}

	it('is sent with every request while there is one', async () => {
		const accessToken = signedInWith('valid');
		const fetch = api();
		const client = createHttpClient({ baseUrl: TEST_BASE_URL, fetch, accessToken });

		await client.get('/x');
		await client.post('/x');
		accessToken.discard();
		await client.get('/x');

		expect(fetch.requests.map(({ headers }) => headers.get('authorization'))).toEqual([
			'Bearer valid',
			'Bearer valid',
			null
		]);
	});

	it('is forgotten when the API refuses it, and a GET is repeated as a guest', async () => {
		const accessToken = signedInWith('expired');
		const fetch = api();
		const client = createHttpClient({ baseUrl: TEST_BASE_URL, fetch, accessToken });

		expect(await client.get('/x')).toMatchObject({ status: 200, body: { guest: true } });
		expect(fetch.requests).toHaveLength(2);
		expect(accessToken.current()).toBeUndefined();
	});

	it('is forgotten after a refused write, which is not repeated', async () => {
		const accessToken = signedInWith('expired');
		const fetch = api();
		const client = createHttpClient({ baseUrl: TEST_BASE_URL, fetch, accessToken });

		expect(await client.post('/x')).toMatchObject({ status: 401 });
		expect(fetch.requests).toHaveLength(1);
		expect(accessToken.current()).toBeUndefined();
	});

	it('does not end a sign-in that happened while the request was under way', async () => {
		const accessToken = signedInWith('expired');
		const answer = api();
		const fetch = fakeFetch((url, request) => {
			if (request.headers.get('authorization') === 'Bearer expired') accessToken.save('valid', 60);
			return answer(url, request);
		});
		const client = createHttpClient({ baseUrl: TEST_BASE_URL, fetch, accessToken });

		expect(await client.get('/x')).toMatchObject({ status: 200, body: { guest: false } });
		expect(accessToken.current()).toBe('valid');
	});

	it('is not involved in a 401 for a guest', async () => {
		const fetch = fakeFetch(() => json({}, 401));
		const accessToken = createAccessTokenStore(memoryStorage());
		const client = createHttpClient({ baseUrl: TEST_BASE_URL, fetch, accessToken });

		expect(await client.get('/x')).toMatchObject({ status: 401 });
		expect(fetch.requests).toHaveLength(1);
	});
});

describe('isCsrfFailure', () => {
	it('recognizes the CSRF errors of Django and DRF', () => {
		expect(isCsrfFailure({ status: 403, body: '<h1>CSRF verification failed.</h1>' })).toBe(true);
		expect(
			isCsrfFailure({ status: 403, body: { detail: 'CSRF Failed: Origin checking failed' } })
		).toBe(true);
	});

	it('ignores other refusals', () => {
		expect(isCsrfFailure({ status: 403, body: { detail: 'Not allowed' } })).toBe(false);
		expect(isCsrfFailure({ status: 400, body: 'CSRF' })).toBe(false);
		expect(isCsrfFailure({ status: 403, body: undefined })).toBe(false);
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
				message: 'GET /x: HTTP 404 – No task x',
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
