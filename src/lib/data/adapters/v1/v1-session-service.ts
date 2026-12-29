/**
 * `SessionService` for the TIRA REST API v1, which signs users in for both API sources
 * (https://docs.tira.io/development/specification/restapi/index.html, "Logging in"):
 *
 * 1. The browser opens the login of a provider (`startLogin`), usually the forum.
 * 2. The backend returns to `/login?code=…&state=…` of the one frontend it knows
 *    (`TIRA_FRONTEND_URL`), so nobody can sign in from another host, e.g. a development server.
 * 3. The frontend exchanges the code for an access token (`completeLogin`), which is valid for 30
 *    days. Whoever has one is signed in.
 *
 * The current API does not know the token, but the session of the forum that step 1 starts as well.
 * Both must belong to the same user: otherwise somebody would see one account and act as another.
 */
import { DataSourceError } from '../../errors.ts';
import { assertOk, createHttpClient } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { once } from '../../internal/once.ts';
import {
	GUEST,
	type SessionService,
	type SignedInUser,
	type Viewer
} from '../../session-service.ts';
import type { ForumSession } from '../legacy/forum-session.ts';
import { createJsonApiClient, fetchResource, type V1ApiOptions } from './json-api.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const V1_SESSION_ENDPOINTS = {
	/** Not versioned, and plain JSON. It names the login and token URLs. */
	configuration: '/.well-known/tira-configuration',
	user: '/v1/user'
} as const;

export interface V1SessionOptions extends V1ApiOptions {
	/** The session of the forum, if the current API relies on it. */
	readonly forum?: ForumSession;
}

export function createV1SessionService({ forum, ...api }: V1SessionOptions): SessionService {
	const { fetch, accessToken } = api;
	const http = createJsonApiClient(api);

	const configuration = once(async () => {
		const response = assertOk(await http.get(V1_SESSION_ENDPOINTS.configuration));
		const json = JsonObject.from(response.body, response.label);
		return {
			tokenUrl: httpUrl(json, 'tokenUrl'),
			providers: json.array('loginProviders', (value, path) => {
				const provider = JsonObject.from(value, path);
				return { id: provider.nonEmptyString('name'), url: httpUrl(provider, 'url') };
			})
		};
	});

	/** The token endpoint: plain JSON instead of JSON:API, which it refuses. */
	async function tokenEndpoint({ authenticated }: { authenticated: boolean }) {
		const { origin, pathname } = (await configuration()).tokenUrl;
		const client = createHttpClient({
			baseUrl: origin,
			fetch,
			credentials: 'omit',
			accessToken: authenticated ? accessToken : undefined
		});
		return { client, path: pathname };
	}

	/** Makes the token useless, and forgets it even if that fails. */
	async function revokeToken(): Promise<void> {
		try {
			const { client, path } = await tokenEndpoint({ authenticated: true });
			const response = await client.delete(path);
			// 401: it did not work any more.
			if (response.status !== 401) assertOk(response);
		} finally {
			accessToken.discard();
		}
	}

	/** The owner of the token; `undefined` if the API refuses it, which makes the client forget it. */
	async function fetchUser(): Promise<SignedInUser | undefined> {
		try {
			const resource = await fetchResource(http, V1_SESSION_ENDPOINTS.user);
			return resource && toUser(resource.attributes);
		} catch (reason) {
			if (reason instanceof DataSourceError && reason.kind === 'unauthorized') return undefined;
			throw reason;
		}
	}

	/**
	 * Asks the forum who is signed in there, and returns whether that is the given user. A failed
	 * check signs nobody out: the current API checks every request itself.
	 */
	async function forumCheck(): Promise<(username: string) => boolean> {
		if (!forum) return () => true;
		try {
			const forumUser = await forum.getUsername();
			// Discourse does not distinguish names by case.
			return (username) => username.toLowerCase() === forumUser?.toLowerCase();
		} catch (reason) {
			console.warn('Could not check who is signed in to the forum:', reason);
			return () => true;
		}
	}

	async function getViewer(): Promise<Viewer> {
		const token = accessToken.current();
		if (!token) return GUEST;

		const [user, isInForum] = await Promise.all([fetchUser(), forumCheck()]);
		if (!user) return GUEST;
		// Somebody signed in or out in another tab meanwhile: the answers may be about two users.
		if (accessToken.current() !== token) return getViewer();
		if (isInForum(user.username)) return user;

		await revokeToken().catch((reason: unknown) =>
			console.warn('Could not revoke the access token:', reason)
		);
		return GUEST;
	}

	return {
		getViewer,

		async loginProviders() {
			const { providers } = await configuration();
			return providers.map(({ id }) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }));
		},

		async startLogin(providerId, state) {
			const { providers } = await configuration();
			const provider = providers.find(({ id }) => id === providerId);
			if (!provider) throw new Error(`Unknown login provider "${providerId}"`);
			const url = new URL(provider.url);
			url.searchParams.set('state', state);
			return url.href;
		},

		async completeLogin(code) {
			// As a guest: the API would refuse the request because of an old token.
			const { client, path } = await tokenEndpoint({ authenticated: false });
			const response = await client.post(path, { body: { code } });
			if (response.status === 400) {
				throw new DataSourceError(
					'unauthorized',
					`${response.label}: the code is invalid, has expired or was already used`,
					{ status: 400 }
				);
			}
			const json = JsonObject.from(assertOk(response).body, response.label);
			accessToken.save(json.nonEmptyString('access_token'), json.count('expires_in'));
		},

		/**
		 * Ends the session of the forum first. If that fails, the user stays signed in and can try
		 * again, instead of leaving a session behind that they do not see.
		 */
		async logout() {
			await forum?.end();
			if (accessToken.current()) await revokeToken();
		}
	};
}

function toUser(attributes: JsonObject): SignedInUser {
	return {
		kind: 'user',
		username: attributes.nonEmptyString('username'),
		displayName: attributes.optionalNonEmptyString('name'),
		avatarUrl: httpUrlOrUndefined(attributes.optionalString('avatar')),
		admin: attributes.optionalBoolean('admin') ?? false,
		teams: attributes.nonEmptyStrings('teams'),
		organizerOf: attributes.nonEmptyStrings('organizations'),
		groups: attributes.nonEmptyStrings('groups')
	};
}

function httpUrl(json: JsonObject, key: string): URL {
	const value = json.nonEmptyString(key);
	const url = URL.canParse(value) ? new URL(value) : undefined;
	if (url?.protocol !== 'https:' && url?.protocol !== 'http:') {
		throw new DataSourceError('invalid-response', `${json.path}.${key}: expected an http(s) URL`);
	}
	return url;
}
