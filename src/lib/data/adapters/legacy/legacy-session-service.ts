/**
 * `SessionService` for the current TIRA API, where Discourse (with the Disraptor plugin) signs
 * users in and Django only reads the headers Disraptor adds.
 *
 * Quirks handled here:
 * - `/api/role` names a role (`admin`, `participant`, `user`, `guest`), not the teams of the user,
 *   so `teams` is always empty. The team for a task comes from the submission service.
 * - Users sign in on the forum's sign-in page (`FORUM_LOGIN_URL`, `https://forum.tira.io/login`),
 *   like the old frontend's hard-coded login link. The `login` of `/.well-known/tira/client` is
 *   not used: by default it is a bare origin (`https://www.tira.io`), which leads to a start page,
 *   not to a sign-in. `loginUrl` overrides it, e.g. for a local Discourse.
 * - The sign-out URL comes from `/.well-known/tira/client` and has no trailing slash, although the
 *   old frontend appends `session/…` directly. Here they are joined with a `/`.
 * - To come back to `returnTo`, the sign-in sets Discourse's `destination_url` cookie, which
 *   Discourse follows after the login (`discourse-destination.ts`). That needs the frontend on the
 *   origin of Discourse or on a host of the same site; elsewhere (e.g. `localhost`) users stay on
 *   the forum after signing in.
 * - Signing out is a Discourse call (`DELETE …/session/{username}` with Discourse's own CSRF
 *   token), so it needs the Discourse cookie: the frontend must be on the same site as Discourse
 *   (e.g. `app.tira.io`), and on another origin Discourse must allow it with CORS.
 * - The session is Discourse's `_t` cookie, which the browser sends itself (`credentials:
 *   'include'`). The frontend never reads, stores or forwards it.
 */
import { DataSourceError, kindForStatus } from '../../errors.ts';
import { assertOk, createHttpClient, type ApiOptions } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { once } from '../../internal/once.ts';
import { FORUM_LOGIN_URL } from '../../../links.ts';
import { GUEST, type SessionService } from '../../session-service.ts';
import { destinationCookie, expiredDestinationCookie } from './discourse-destination.ts';
import { legacyErrorMessage } from './envelope.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_SESSION_ENDPOINTS = {
	/** E1 */ wellKnown: '/.well-known/tira/client',
	/** E3 */ role: '/api/role',
	/** E4 (Discourse), below the `api` URL */ discourseCsrf: 'session/csrf',
	/** E5 (Discourse), below the `logout` URL */ discourseSession: 'session/{username}'
} as const;

const SIGNED_IN_ROLES = new Set(['admin', 'participant', 'user']);

export function createLegacySessionService({
	baseUrl,
	fetch,
	loginUrl = FORUM_LOGIN_URL,
	frontendUrl = () => globalThis.location?.href,
	writeCookie = (cookie) => {
		if (typeof document !== 'undefined') document.cookie = cookie;
	}
}: ApiOptions & {
	/** Where users sign in. Default: the forum's sign-in page. */
	readonly loginUrl?: string;
	/** The page's URL, for where Discourse returns to. Default: the browser's location. */
	readonly frontendUrl?: () => string | undefined;
	/** Sets a cookie, in `document.cookie` form. Default: `document.cookie`. */
	readonly writeCookie?: (cookie: string) => void;
}): SessionService {
	/** Sets or removes Discourse's `destination_url` cookie, if Discourse can read one of ours. */
	function writeDestination(cookieFor: (frontend: string) => string | undefined) {
		const frontend = frontendUrl();
		const cookie = frontend ? cookieFor(frontend) : undefined;
		if (cookie) writeCookie(cookie);
	}

	const http = createHttpClient({ baseUrl, fetch, credentials: 'include' });

	const wellKnown = once(async () => {
		const response = assertOk(
			await http.get(LEGACY_SESSION_ENDPOINTS.wellKnown),
			legacyErrorMessage
		);
		const json = JsonObject.from(response.body, response.label);
		return {
			api: json.nonEmptyString('api'),
			logout: json.nonEmptyString('logout')
		};
	});

	/** The username of the last `getViewer()`, which signing out needs. */
	let username: string | undefined;

	return {
		async getViewer() {
			const response = assertOk(await http.get(LEGACY_SESSION_ENDPOINTS.role), legacyErrorMessage);
			const role = JsonObject.from(response.body, response.label);
			const name = role.optionalString('role');
			if (!name || !SIGNED_IN_ROLES.has(name)) {
				username = undefined;
				return GUEST;
			}
			username = role.object('context').nonEmptyString('user_id');
			// Back from signing in: Discourse has used the cookie, if it did not delete it itself.
			writeDestination((frontend) => expiredDestinationCookie(frontend, loginUrl));
			const organizerTeams = role.raw('organizer_teams');
			return {
				kind: 'user',
				username,
				admin: name === 'admin',
				teams: [],
				organizerOf: Array.isArray(organizerTeams)
					? organizerTeams.filter((team): team is string => typeof team === 'string' && !!team)
					: []
			};
		},

		async startLogin(returnTo) {
			writeDestination((frontend) => destinationCookie(returnTo, frontend, loginUrl));
			return loginUrl;
		},

		async logout() {
			if (!username) return;
			const { api, logout } = await wellKnown();
			const csrfResponse = await fetch(joinUrl(api, LEGACY_SESSION_ENDPOINTS.discourseCsrf), {
				credentials: 'include',
				headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
			});
			const csrf = csrfResponse.ok ? ((await csrfResponse.json()) as { csrf?: unknown }).csrf : '';
			if (typeof csrf !== 'string' || !csrf) {
				throw new DataSourceError(
					kindForStatus(csrfResponse.status),
					`GET ${LEGACY_SESSION_ENDPOINTS.discourseCsrf}: no Discourse CSRF token (HTTP ${csrfResponse.status})`,
					{ status: csrfResponse.status }
				);
			}
			const path = LEGACY_SESSION_ENDPOINTS.discourseSession.replace(
				'{username}',
				encodeURIComponent(username)
			);
			const response = await fetch(joinUrl(logout, path), {
				method: 'DELETE',
				credentials: 'include',
				headers: { 'X-CSRF-Token': csrf, 'X-Requested-With': 'XMLHttpRequest' }
			});
			if (!response.ok) {
				throw new DataSourceError(
					kindForStatus(response.status),
					`DELETE ${path}: HTTP ${response.status}`,
					{ status: response.status }
				);
			}
			username = undefined;
		}
	};
}

function joinUrl(base: string, path: string): string {
	return `${base.replace(/\/+$/, '')}/${path}`;
}
