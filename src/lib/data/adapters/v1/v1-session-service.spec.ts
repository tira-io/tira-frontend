import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccessTokenStore } from '../../internal/access-token.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import { GUEST } from '../../session-service.ts';
import type { ForumSession } from '../legacy/forum-session.ts';
import { jsonApi, tokenStore } from './testing.ts';
import { createV1SessionService } from './v1-session-service.ts';

const CONFIGURATION = {
	loginProviders: [{ name: 'discourse', url: `${TEST_BASE_URL}/auth/discourse/login` }],
	tokenUrl: `${TEST_BASE_URL}/auth/token`
};

const USER = {
	username: 'jo',
	name: 'Jo Doe',
	avatar: 'https://forum.test/a.png',
	admin: false,
	organizations: ['webis'],
	teams: ['team-a'],
	groups: ['tira_org_webis', 'tira_vm_team-a']
};

const unauthorized = () => jsonApi({ errors: [{ detail: 'Invalid token.', status: '401' }] }, 401);

type Answers = Record<string, (request: RecordedRequest) => Response | Promise<Response>>;

/** The API; `answers` replaces single endpoints, by method and path. */
function api(answers: Answers = {}) {
	const all: Answers = {
		'GET /.well-known/tira-configuration': () => json(CONFIGURATION),
		'GET /v1/user': () => jsonApi({ data: { type: 'users', id: 'jo', attributes: USER } }),
		'POST /auth/token': () =>
			json({ access_token: 'new', token_type: 'Bearer', expires_in: 2_592_000 }),
		'DELETE /auth/token': () => new Response(null, { status: 204 }),
		...answers
	};
	return fakeFetch((url, request) => all[`${request.method} ${url.pathname}`](request));
}

const forumWith = (username?: string) => ({
	getUsername: vi.fn(async () => username),
	end: vi.fn(async () => {})
});

function service(
	fetch: ReturnType<typeof fakeFetch>,
	{
		accessToken = tokenStore('t1'),
		forum
	}: { accessToken?: AccessTokenStore; forum?: ForumSession } = {}
) {
	return createV1SessionService({ baseUrl: TEST_BASE_URL, fetch, accessToken, forum });
}

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
	vi.restoreAllMocks();
});

describe('the viewer', () => {
	it('is a guest without a token, and nobody is asked', async () => {
		const fetch = api();
		const forum = forumWith('jo');
		expect(await service(fetch, { accessToken: tokenStore(), forum }).getViewer()).toBe(GUEST);
		expect(fetch.requests).toEqual([]);
		expect(forum.getUsername).not.toHaveBeenCalled();
	});

	it('is the owner of the token, with their roles', async () => {
		const fetch = api();
		expect(await service(fetch, { forum: forumWith('Jo') }).getViewer()).toEqual({
			kind: 'user',
			username: 'jo',
			displayName: 'Jo Doe',
			avatarUrl: 'https://forum.test/a.png',
			admin: false,
			teams: ['team-a'],
			organizerOf: ['webis'],
			groups: ['tira_org_webis', 'tira_vm_team-a']
		});
		expect(fetch.requests[0].headers.get('authorization')).toBe('Bearer t1');
		expect(fetch.requests[0].credentials).toBe('omit');
	});

	it('has no avatar if its URL is not http(s)', async () => {
		const attributes = { ...USER, avatar: 'javascript:alert(1)', name: '' };
		const fetch = api({
			'GET /v1/user': () => jsonApi({ data: { type: 'users', id: 'jo', attributes } })
		});
		expect(await service(fetch).getViewer()).toMatchObject({
			username: 'jo',
			displayName: undefined,
			avatarUrl: undefined
		});
	});

	it('is a guest if the API refuses the token, which is forgotten', async () => {
		const accessToken = tokenStore('old');
		const fetch = api({ 'GET /v1/user': unauthorized });
		expect(await service(fetch, { accessToken }).getViewer()).toBe(GUEST);
		expect(accessToken.current()).toBeUndefined();
	});

	it('is unknown if the API fails, and keeps the token', async () => {
		const accessToken = tokenStore('t1');
		const fetch = api({ 'GET /v1/user': () => jsonApi({}, 503) });
		await expect(service(fetch, { accessToken }).getViewer()).rejects.toMatchObject({
			kind: 'server'
		});
		expect(accessToken.current()).toBe('t1');
	});

	it.each([
		['nobody', undefined],
		['somebody else', 'alex']
	])('is signed out if the forum knows %s, so nobody acts as another user', async (_, name) => {
		const accessToken = tokenStore('t1');
		const fetch = api();
		expect(await service(fetch, { accessToken, forum: forumWith(name) }).getViewer()).toBe(GUEST);

		const revoked = fetch.requests.at(-1);
		expect(revoked?.method).toBe('DELETE');
		expect(revoked?.headers.get('authorization')).toBe('Bearer t1');
		expect(accessToken.current()).toBeUndefined();
	});

	it('is signed out in this browser even if the token cannot be revoked', async () => {
		const accessToken = tokenStore('t1');
		const fetch = api({ 'DELETE /auth/token': () => json({}, 503) });
		expect(await service(fetch, { accessToken, forum: forumWith() }).getViewer()).toBe(GUEST);
		expect(accessToken.current()).toBeUndefined();
	});

	it('stays signed in if the forum cannot be asked', async () => {
		const forum = { ...forumWith(), getUsername: () => Promise.reject(new Error('down')) };
		expect(await service(api(), { forum }).getViewer()).toMatchObject({ username: 'jo' });
	});

	it('is asked for again if somebody else signs in meanwhile', async () => {
		const accessToken = tokenStore('t1');
		const forum = forumWith('alex');
		const fetch = api({
			'GET /v1/user': ({ headers }) => {
				const old = headers.get('authorization') === 'Bearer t1';
				if (old) accessToken.save('t2', 60);
				const attributes = { ...USER, username: old ? 'jo' : 'alex' };
				return jsonApi({ data: { type: 'users', id: 'x', attributes } });
			}
		});
		expect(await service(fetch, { accessToken, forum }).getViewer()).toMatchObject({
			username: 'alex'
		});
		expect(accessToken.current()).toBe('t2');
	});
});

describe('signing in', () => {
	it('offers the providers of the server, which it asks once', async () => {
		const fetch = api();
		const sessions = service(fetch, { accessToken: tokenStore() });
		expect(await sessions.loginProviders()).toEqual([{ id: 'discourse', name: 'Discourse' }]);
		expect(await sessions.startLogin('discourse', 'a&b')).toBe(
			`${TEST_BASE_URL}/auth/discourse/login?state=a%26b`
		);
		expect(fetch.paths()).toEqual(['/.well-known/tira-configuration']);
		await expect(sessions.startLogin('other', 's')).rejects.toThrow('other');
	});

	it('does not open an address that is not http(s)', async () => {
		const fetch = api({
			'GET /.well-known/tira-configuration': () =>
				json({ ...CONFIGURATION, loginProviders: [{ name: 'x', url: 'javascript:alert(1)' }] })
		});
		await expect(service(fetch).loginProviders()).rejects.toMatchObject({
			kind: 'invalid-response'
		});
	});

	it('exchanges the code for a token, as a guest and as plain JSON', async () => {
		const accessToken = tokenStore('old');
		const fetch = api();
		await service(fetch, { accessToken }).completeLogin('c1');

		const request = fetch.requests.at(-1);
		expect(request?.url.pathname).toBe('/auth/token');
		expect(request?.body).toBe('{"code":"c1"}');
		// The endpoint answers 406 to the JSON:API type.
		expect(request?.headers.get('accept')).toContain('application/json');
		expect(request?.headers.get('content-type')).toBe('application/json');
		expect(request?.headers.has('authorization')).toBe(false);
		expect(request?.credentials).toBe('omit');
		expect(accessToken.current()).toBe('new');
	});

	it('tells an expired code from other failures', async () => {
		const accessToken = tokenStore();
		const refused = api({ 'POST /auth/token': () => json({ code: 'The code is invalid.' }, 400) });
		await expect(service(refused, { accessToken }).completeLogin('c1')).rejects.toMatchObject({
			kind: 'unauthorized'
		});
		const down = api({ 'POST /auth/token': () => json({}, 503) });
		await expect(service(down, { accessToken }).completeLogin('c1')).rejects.toMatchObject({
			kind: 'server'
		});
		expect(accessToken.current()).toBeUndefined();
	});
});

describe('signing out', () => {
	it('ends the session of the forum and revokes the token', async () => {
		const accessToken = tokenStore('t1');
		const fetch = api();
		const forum = forumWith('jo');
		await service(fetch, { accessToken, forum }).logout();

		expect(forum.end).toHaveBeenCalledOnce();
		expect(fetch.requests.at(-1)?.method).toBe('DELETE');
		expect(fetch.requests.at(-1)?.headers.get('authorization')).toBe('Bearer t1');
		expect(accessToken.current()).toBeUndefined();
	});

	it('accepts a token that does not work any more', async () => {
		const accessToken = tokenStore('old');
		await service(api({ 'DELETE /auth/token': unauthorized }), { accessToken }).logout();
		expect(accessToken.current()).toBeUndefined();
	});

	it('leaves the user signed in if the session of the forum does not end', async () => {
		const accessToken = tokenStore('t1');
		const fetch = api();
		const forum = { ...forumWith('jo'), end: () => Promise.reject(new Error('down')) };
		await expect(service(fetch, { accessToken, forum }).logout()).rejects.toThrow('down');
		expect(accessToken.current()).toBe('t1');
		expect(fetch.requests).toEqual([]);
	});
});
