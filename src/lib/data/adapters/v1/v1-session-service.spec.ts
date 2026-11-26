import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { GUEST } from '../../session-service.ts';
import { createV1SessionService } from './v1-session-service.ts';

function service(fetch: Fetch, options: { baseUrl?: string; frontendOrigin?: string } = {}) {
	return createV1SessionService({
		baseUrl: options.baseUrl ?? TEST_BASE_URL,
		fetch,
		frontendOrigin: options.frontendOrigin ?? TEST_BASE_URL
	});
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('v1 session service', () => {
	describe('getViewer', () => {
		it('is a guest on 401', async () => {
			const fetch = fakeFetch(() => json({ title: 'Unauthorized' }, 401));
			expect(await service(fetch).getViewer()).toBe(GUEST);
			expect(fetch.paths()).toEqual(['/v1/user']);
		});

		it('reads the user and their roles, and sends the session cookie', async () => {
			const fetch = fakeFetch(() =>
				json({
					username: 'jonas',
					displayName: 'Jonas',
					avatarUrl: 'https://forum.example/a.png',
					admin: false,
					teams: ['team-a'],
					organizerOf: ['webis']
				})
			);
			expect(await service(fetch).getViewer()).toEqual({
				kind: 'user',
				username: 'jonas',
				displayName: 'Jonas',
				avatarUrl: 'https://forum.example/a.png',
				admin: false,
				teams: ['team-a'],
				organizerOf: ['webis']
			});
			expect(fetch.requests[0]?.credentials).toBe('include');
		});

		it('accepts the user object the backend returns today ({ username, groups })', async () => {
			const fetch = fakeFetch(() => json({ username: 'jonas', groups: ['tira_vm_team-a'] }));
			expect(await service(fetch).getViewer()).toEqual({
				kind: 'user',
				username: 'jonas',
				admin: false,
				teams: [],
				organizerOf: []
			});
		});

		it('drops an avatar URL that is not http(s)', async () => {
			const fetch = fakeFetch(() => json({ username: 'jonas', avatarUrl: 'javascript:alert(1)' }));
			const viewer = await service(fetch).getViewer();
			expect(viewer.kind === 'user' && viewer.avatarUrl).toBeUndefined();
		});

		it('rejects if the backend fails', async () => {
			const fetch = fakeFetch(() => json({ detail: 'down' }, 503));
			await expect(service(fetch).getViewer()).rejects.toBeInstanceOf(DataSourceError);
		});
	});

	describe('startLogin', () => {
		it('returns the path to come back to if the API is on the frontend origin', async () => {
			const url = await service(fakeFetch(() => json({}))).startLogin('/tasks/x?tab=y');
			expect(url).toBe(`${TEST_BASE_URL}/v1/auth/login?next=%2Ftasks%2Fx%3Ftab%3Dy`);
		});

		it('returns an absolute URL to come back to if the API is on another origin', async () => {
			const url = await service(
				fakeFetch(() => json({})),
				{
					baseUrl: 'https://api.tira.test',
					frontendOrigin: 'https://tira.test'
				}
			).startLogin('/tasks');
			expect(url).toBe('https://api.tira.test/v1/auth/login?next=https%3A%2F%2Ftira.test%2Ftasks');
		});

		it('does not pass on a return address of another site', async () => {
			const url = await service(fakeFetch(() => json({}))).startLogin('https://evil.example/');
			expect(new URL(url ?? '').searchParams.get('next')).toBe('/');
		});
	});

	describe('logout', () => {
		it('posts with the CSRF token from the cookie', async () => {
			vi.stubGlobal('document', { cookie: 'other=1; csrftoken=abc%3D' });
			const fetch = fakeFetch(() => new Response(null, { status: 204 }));
			await service(fetch).logout();

			const [request] = fetch.requests;
			expect(request?.method).toBe('POST');
			expect(request?.url.pathname).toBe('/v1/auth/logout');
			expect(request?.headers.get('x-csrftoken')).toBe('abc=');
			expect(request?.credentials).toBe('include');
		});

		it('accepts a session that has ended already', async () => {
			await expect(service(fakeFetch(() => json({}, 401))).logout()).resolves.toBeUndefined();
		});

		it('rejects if the backend refuses', async () => {
			await expect(service(fakeFetch(() => json({}, 403))).logout()).rejects.toMatchObject({
				kind: 'forbidden'
			});
		});
	});
});
