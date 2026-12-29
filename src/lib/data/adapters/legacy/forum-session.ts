/**
 * The session of the forum (Discourse), which the current API relies on: the browser sends it as the
 * cookie `_t`, and Discourse's proxy (the Disraptor plugin) tells the backend who that is. Signing in
 * through the v1 API goes through the forum, so it starts this session as well.
 *
 * The frontend never reads, stores or forwards the cookie. The browser only sends it to the forum if
 * the frontend is on the same site (`www.tira.io` for `forum.tira.io`), and Discourse must allow the
 * frontend with CORS.
 */
import { isLoopback } from '../../config.ts';
import { assertOk, createHttpClient, expandPath, type ApiOptions } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { legacyErrorMessage } from './envelope.ts';

/** The endpoints this module uses, written exactly as in the specification. */
const FORUM_SESSION_ENDPOINTS = {
	/** E3 */ role: '/api/role',
	/** E4 (Discourse) */ csrf: '/session/csrf',
	/** E5 (Discourse) */ session: '/session/{username}'
} as const;

/** The roles `/api/role` names for a signed-in user; others are `guest` and `forbidden`. */
const SIGNED_IN_ROLES: ReadonlySet<string | undefined> = new Set(['admin', 'participant', 'user']);

export interface ForumSession {
	/** Who is signed in to the forum in this browser; `undefined` if nobody is. */
	getUsername(): Promise<string | undefined>;
	/** Signs out of the forum. Does nothing if nobody is signed in there. */
	end(): Promise<void>;
}

export function createForumSession({ baseUrl, fetch }: ApiOptions): ForumSession {
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include' });

	async function getUsername(): Promise<string | undefined> {
		const response = assertOk(await http.get(FORUM_SESSION_ENDPOINTS.role), legacyErrorMessage);
		const role = JsonObject.from(response.body, response.label);
		return SIGNED_IN_ROLES.has(role.optionalString('role'))
			? role.object('context').nonEmptyString('user_id')
			: undefined;
	}

	return {
		getUsername,

		async end() {
			const username = await getUsername();
			if (!username) return;
			// Discourse has a CSRF token of its own, and only gives it to scripts.
			const script = { 'X-Requested-With': 'XMLHttpRequest' };
			const csrf = await http.get(FORUM_SESSION_ENDPOINTS.csrf, undefined, { headers: script });
			const token = JsonObject.from(assertOk(csrf).body, csrf.label).nonEmptyString('csrf');
			assertOk(
				await http.delete(expandPath(FORUM_SESSION_ENDPOINTS.session, { username }), {
					headers: { ...script, 'X-CSRF-Token': token }
				})
			);
		}
	};
}

/**
 * Whether the current API is behind the forum. It is not on a development machine, where the backend
 * decides itself who is signed in.
 *
 * @param devProxy The backend behind the development server, which answers if `apiUrl` names no host.
 */
export function isBehindForum(apiUrl: string, devProxy: string): boolean {
	const host = [apiUrl, devProxy].find((url) => /^https?:/.test(url));
	return !host || !isLoopback(host);
}
