import { describe, expect, it } from 'vitest';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { GUEST } from '../../session-service.ts';
import { createLegacySessionService } from './legacy-session-service.ts';

const WELL_KNOWN = {
	api: 'https://tira.test',
	archived: 'https://archive.tira.test',
	login: 'https://tira.test/login',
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

	it('asks Discourse to return to the page after signing in, and clears that once back', async () => {
		let signedIn = false;
		const fetch = fakeFetch(() =>
			json(
				signedIn
					? { status: 0, role: 'user', context: { user_id: 'jo' } }
					: { status: 0, role: 'guest', context: {} }
			)
		);
		const cookies: string[] = [];
		const tira = createLegacySessionService({
			baseUrl: TEST_BASE_URL,
			fetch,
			loginUrl: 'https://forum.tira.io/login',
			frontendUrl: () => 'https://app.tira.io/login?next=%2Fclaim',
			writeCookie: (cookie) => cookies.push(cookie)
		});

		expect(await tira.startLogin('/claim')).toBe('https://forum.tira.io/login');
		await tira.getViewer();
		expect(cookies).toEqual([
			'destination_url=https%3A%2F%2Fapp.tira.io%2Fclaim; Path=/; Max-Age=600; SameSite=Lax; Domain=tira.io; Secure'
		]);

		signedIn = true;
		await tira.getViewer();
		expect(cookies.at(-1)).toBe(
			'destination_url=; Path=/; Max-Age=0; SameSite=Lax; Domain=tira.io; Secure'
		);
	});

	it("signs in on the forum's sign-in page, without a request", async () => {
		const fetch = fakeFetch(() => json(WELL_KNOWN));
		expect(await service(fetch).startLogin('/tasks')).toBe('https://forum.tira.io/login');
		expect(fetch.paths()).toEqual([]);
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
