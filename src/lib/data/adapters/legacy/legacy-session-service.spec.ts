import { describe, expect, it } from 'vitest';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { GUEST } from '../../session-service.ts';
import { createLegacySessionService } from './legacy-session-service.ts';

const WELL_KNOWN = {
	api: 'https://tira.test',
	archived: 'https://archive.tira.test',
	login: 'https://tira.test',
	logout: 'https://tira.test',
	notifications: 'https://tira.test/notifications',
	disraptorURL: 'https://tira.test'
};

function service(fetch: Fetch) {
	return createLegacySessionService({ baseUrl: TEST_BASE_URL, fetch });
}

describe('legacy session service', () => {
	it.each(['guest', 'forbidden', undefined])('is a guest for the role %s', async (role) => {
		const fetch = fakeFetch(() => json({ status: 0, role, context: {} }));
		expect(await service(fetch).getViewer()).toBe(GUEST);
	});

	it('sends the session cookie, also to an API on another origin', async () => {
		const fetch = fakeFetch(() => json({ status: 0, role: 'guest', context: {} }));
		await service(fetch).getViewer();
		expect(fetch.requests[0]?.credentials).toBe('include');
	});

	it('reads the user, admin flag and organizer teams', async () => {
		const fetch = fakeFetch(() =>
			json({
				status: 0,
				role: 'admin',
				csrf: 'c',
				organizer_teams: ['webis', 7],
				context: { user_id: 'jonas' }
			})
		);
		expect(await service(fetch).getViewer()).toEqual({
			kind: 'user',
			username: 'jonas',
			admin: true,
			teams: [],
			organizerOf: ['webis']
		});
	});

	describe('startLogin', () => {
		/** Discourse with the given answer to the check of the return permalink. */
		function discourse(permalink: () => Response) {
			return fakeFetch((url) =>
				url.pathname === '/permalink-check.json' ? permalink() : json(WELL_KNOWN)
			);
		}
		const signIn = (fetch: Fetch, frontendOrigin = 'https://beta.tira.test') =>
			createLegacySessionService({ baseUrl: TEST_BASE_URL, fetch, frontendOrigin }).startLogin(
				'/tasks/t?a=b'
			);

		it('returns through the permalink of this frontend', async () => {
			const fetch = discourse(() =>
				json({ found: true, target_url: 'https://beta.tira.test/login?returned' })
			);

			expect(await signIn(fetch)).toBe(
				'https://tira.test/login?redirect=%2Freturn-to-beta-tira-test'
			);
			expect(fetch.paths()).toEqual(['/permalink-check.json?path=/return-to-beta-tira-test']);
			expect(fetch.requests[0].credentials).toBe('omit');
		});

		it.each([
			['is missing', () => json({ found: false, html: '…' })],
			['leads elsewhere', () => json({ found: true, target_url: 'https://evil.test/login' })],
			['leads to a page of Discourse', () => json({ found: true, target_url: '/t/1' })],
			['cannot be checked', () => new Response(null, { status: 500 })],
			['answers no JSON', () => new Response('<html>')]
		])('still opens the sign-in page if the permalink %s', async (_, permalink) => {
			expect(await signIn(discourse(permalink))).toBe('https://tira.test/login');
		});

		it('returns to the page itself on the origin of Discourse', async () => {
			const fetch = discourse(() => json({}));

			expect(await signIn(fetch, 'https://tira.test')).toBe(
				'https://tira.test/login?redirect=%2Ftasks%2Ft%3Fa%3Db'
			);
			expect(fetch.paths()).toEqual([]);
		});
	});

	describe('host of Discourse', () => {
		// Like the live system, which names www.tira.io on every host.
		const wellKnown = {
			...WELL_KNOWN,
			api: 'https://named.test',
			login: 'https://named.test',
			logout: 'https://named.test/'
		};

		it.each([
			{
				api: 'the host of a remote API',
				options: { baseUrl: 'https://forum.test' },
				login: 'https://forum.test/login',
				logout: 'https://forum.test/session/jo'
			},
			{
				api: 'the host behind the development proxy, signing out through the proxy',
				options: { baseUrl: '', proxiedUrl: 'https://forum.test/' },
				login: 'https://forum.test/login',
				logout: '/session/jo'
			},
			{
				api: 'the host that a local backend names',
				options: { baseUrl: '', proxiedUrl: 'https://127.0.0.1:8080/' },
				login: 'https://named.test/login',
				logout: 'https://named.test/session/jo'
			}
		])('is $api', async ({ options, login, logout }) => {
			const urls: string[] = [];
			const fetch: Fetch = async (input) => {
				const url = String(input);
				urls.push(url);
				if (url.includes('/api/role')) {
					return json({ status: 0, role: 'user', context: { user_id: 'jo' } });
				}
				if (url.includes('/.well-known/')) return json(wellKnown);
				if (url.includes('/session/csrf')) return json({ csrf: 'c' });
				return url.includes('/permalink-check.json') ? json({ found: false }) : new Response();
			};
			const session = createLegacySessionService({
				...options,
				fetch,
				frontendOrigin: 'http://localhost:5173'
			});

			expect(await session.startLogin('/')).toBe(login);
			expect(urls.filter((url) => url.includes('permalink-check'))).toEqual([]);
			await session.getViewer();
			await session.logout();
			expect(urls.at(-1)).toBe(logout);
			expect(urls.at(-2)).toBe(logout.replace('/jo', '/csrf'));
		});
	});

	it('signs out at Discourse with its CSRF token, joining the URLs with a slash', async () => {
		const fetch = fakeFetch((url) => {
			if (url.pathname === '/api/role') {
				return json({ status: 0, role: 'user', context: { user_id: 'jo nas' } });
			}
			if (url.pathname === '/.well-known/tira/client') return json(WELL_KNOWN);
			if (url.pathname === '/session/csrf') return json({ csrf: 'discourse-csrf' });
			return new Response(null, { status: 200 });
		});
		const session = service(fetch);
		await session.getViewer();
		await session.logout();

		const logout = fetch.requests.at(-1);
		expect(logout?.method).toBe('DELETE');
		expect(logout?.url.href).toBe('https://tira.test/session/jo%20nas');
		expect(logout?.headers.get('x-csrf-token')).toBe('discourse-csrf');
	});

	it('does nothing to sign out a guest', async () => {
		const fetch = fakeFetch(() => json({}));
		await service(fetch).logout();
		expect(fetch.requests).toEqual([]);
	});
});
