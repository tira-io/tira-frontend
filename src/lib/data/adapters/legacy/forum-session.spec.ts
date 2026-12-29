import { describe, expect, it } from 'vitest';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import { createForumSession, isBehindForum } from './forum-session.ts';

const forum = (fetch: ReturnType<typeof fakeFetch>) =>
	createForumSession({ baseUrl: TEST_BASE_URL, fetch });

/** The answers of the forum; `role` is the one of `/api/role`. */
const answers = (role: object, logout = () => json({ success: 'OK' })) =>
	fakeFetch((url) => {
		if (url.pathname === '/api/role') return json({ status: 0, ...role });
		return url.pathname === '/session/csrf' ? json({ csrf: 'discourse-csrf' }) : logout();
	});

describe('the session of the forum', () => {
	it.each(['admin', 'participant', 'user'])('belongs to a user with the role %s', async (role) => {
		const fetch = answers({ role, context: { user_id: 'jo' } });
		expect(await forum(fetch).getUsername()).toBe('jo');
		expect(fetch.requests[0].credentials).toBe('include');
	});

	it.each(['guest', 'forbidden', undefined])('is missing for the role %s', async (role) => {
		expect(await forum(answers({ role, context: {} })).getUsername()).toBeUndefined();
	});

	it('ends with the CSRF token of Discourse', async () => {
		const fetch = answers({ role: 'user', context: { user_id: 'jo nas' } });
		await forum(fetch).end();

		const logout = fetch.requests.at(-1);
		expect(logout?.method).toBe('DELETE');
		expect(logout?.url.pathname).toBe('/session/jo%20nas');
		expect(logout?.headers.get('x-csrf-token')).toBe('discourse-csrf');
		expect(logout?.headers.get('x-requested-with')).toBe('XMLHttpRequest');
		expect(logout?.credentials).toBe('include');
	});

	it('needs no end if there is none', async () => {
		const fetch = answers({ role: 'guest', context: {} });
		await forum(fetch).end();
		expect(fetch.paths()).toEqual(['/api/role']);
	});

	it('reports that it could not be ended', async () => {
		const fetch = answers({ role: 'user', context: { user_id: 'jo' } }, () => json({}, 403));
		await expect(forum(fetch).end()).rejects.toMatchObject({ kind: 'forbidden' });
	});
});

describe('isBehindForum', () => {
	it.each([
		['https://forum.tira.io', '', true],
		['', 'https://forum.tira.io/', true],
		['', 'https://127.0.0.1:8080/', false],
		['http://localhost:8080', '', false]
	])('for the API %j behind the proxy %j is %s', (apiUrl, devProxy, expected) => {
		expect(isBehindForum(apiUrl, devProxy)).toBe(expected);
	});
});
