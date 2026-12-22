/**
 * `SessionService` for the current TIRA API, where Discourse (with the Disraptor plugin) signs
 * users in and Django only reads the headers Disraptor adds.
 *
 * Quirks handled here:
 * - `/api/role` names a role (`admin`, `participant`, `user`, `guest`), not the teams of the user,
 *   so `teams` is always empty. The team for a task comes from the submission service.
 * - Users sign in and out on the API's own host, because Discourse's cookies are host-only: a
 *   session of another host of the same Discourse would not reach the API. `/.well-known/tira/client`
 *   names one fixed host (`https://www.tira.io`), whichever host answers, so it only counts for a
 *   local backend, which has its Discourse elsewhere. Its URLs have no trailing slash, although the
 *   old frontend appends `session/…` directly. Here they are joined with a `/`.
 * - Discourse only returns to paths of its own host after signing in (`/login?redirect=/path`), also
 *   for users who are signed in already. To come back to this frontend, that path is a permalink an
 *   admin created in Discourse, `/return-to-<host>`, which leads to `<frontend>/login?returned`
 *   (see docs/deployment.md). Discourse says whether it exists; without it, users stay on TIRA's
 *   start page after signing in.
 * - Signing out is a Discourse call (`DELETE …/session/{username}` with Discourse's own CSRF
 *   token), so it needs the Discourse cookie: the frontend must be on the same site as Discourse
 *   (e.g. `app.tira.io`), and on another origin Discourse must allow it with CORS.
 * - The session is Discourse's `_t` cookie, which the browser sends itself (`credentials:
 *   'include'`). The frontend never reads, stores or forwards it.
 */
import { DataSourceError, kindForStatus } from '../../errors.ts';
import { isLoopback } from '../../config.ts';
import { assertOk, createHttpClient, type ApiOptions } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { once } from '../../internal/once.ts';
import { GUEST, safeReturnPath, type SessionService } from '../../session-service.ts';
import { legacyErrorMessage } from './envelope.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_SESSION_ENDPOINTS = {
	/** E1 */ wellKnown: '/.well-known/tira/client',
	/** E3 */ role: '/api/role',
	/** E4 (Discourse), below the `api` URL */ discourseCsrf: 'session/csrf',
	/** E5 (Discourse), below the `logout` URL */ discourseSession: 'session/{username}',
	/** Discourse, below the `login` URL */ discourseLogin: 'login',
	/** Discourse, below the `login` URL, with the query `path` */
	discoursePermalink: 'permalink-check.json'
} as const;

/** Signing in must not wait long for the answer whether Discourse can return to this frontend. */
const PERMALINK_TIMEOUT_MS = 3000;

const SIGNED_IN_ROLES = new Set(['admin', 'participant', 'user']);

export function createLegacySessionService({
	baseUrl,
	proxiedUrl = '',
	fetch,
	frontendOrigin = globalThis.location?.origin
}: ApiOptions & {
	/** The backend behind `baseUrl` if a development server forwards the API. */
	readonly proxiedUrl?: string;
	/** Origin of the frontend, to return to after signing in. Default: the page's origin. */
	readonly frontendOrigin?: string;
}): SessionService {
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include' });

	const wellKnown = once(async () => {
		const response = assertOk(
			await http.get(LEGACY_SESSION_ENDPOINTS.wellKnown),
			legacyErrorMessage
		);
		const json = JsonObject.from(response.body, response.label);
		return {
			api: json.nonEmptyString('api'),
			login: json.nonEmptyString('login'),
			logout: json.nonEmptyString('logout')
		};
	});

	/** Where Discourse's pages and its session endpoints are. */
	async function discourse(): Promise<{ login: string; csrf: string; logout: string }> {
		const direct = remoteOrigin(baseUrl);
		if (direct) return { login: direct, csrf: direct, logout: direct };
		// The browser leaves for the page, but calls the endpoints through the proxy, without CORS.
		const proxied = remoteOrigin(proxiedUrl);
		if (proxied) return { login: proxied, csrf: '', logout: '' };
		const { api, login, logout } = await wellKnown();
		return { login, csrf: api, logout };
	}

	/** The path of Discourse that leads back to this frontend after signing in, if there is one. */
	async function returnPathOnDiscourse(
		login: string,
		returnTo: string
	): Promise<string | undefined> {
		if (!frontendOrigin) return undefined;
		if (new URL(login).origin === frontendOrigin) return safeReturnPath(returnTo);
		// Nobody can sign in from a development server with a remote session, so do not even ask.
		if (isLoopback(frontendOrigin) && !isLoopback(login)) return undefined;
		const path = returnPermalink(frontendOrigin);
		try {
			const response = await fetch(
				`${joinUrl(login, LEGACY_SESSION_ENDPOINTS.discoursePermalink)}?path=${encodeURIComponent(path)}`,
				{ credentials: 'omit', signal: AbortSignal.timeout(PERMALINK_TIMEOUT_MS) }
			);
			if (!response.ok) return undefined;
			const { target_url: target } = (await response.json()) as { target_url?: unknown };
			// A permalink to anywhere else would strand the user.
			return typeof target === 'string' && new URL(target).origin === frontendOrigin
				? path
				: undefined;
		} catch {
			// Returning is a convenience: signing in works without it.
			return undefined;
		}
	}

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
			const { login } = await discourse();
			const url = joinUrl(login, LEGACY_SESSION_ENDPOINTS.discourseLogin);
			const redirect = await returnPathOnDiscourse(login, returnTo);
			return redirect ? `${url}?redirect=${encodeURIComponent(redirect)}` : url;
		},

		async logout() {
			if (!username) return;
			const { csrf: csrfUrl, logout } = await discourse();
			const csrfResponse = await fetch(joinUrl(csrfUrl, LEGACY_SESSION_ENDPOINTS.discourseCsrf), {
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

/** The Discourse permalink for a frontend, e.g. `/return-to-beta-tira-io` (it must have no dots). */
export function returnPermalink(frontendOrigin: string): string {
	return `/return-to-${new URL(frontendOrigin).hostname.replaceAll('.', '-')}`;
}

/** The origin of an absolute URL of another machine; `undefined` for a path or a local backend. */
function remoteOrigin(url: string): string | undefined {
	return /^https?:/.test(url) && !isLoopback(url) ? new URL(url).origin : undefined;
}

function joinUrl(base: string, path: string): string {
	return `${base.replace(/\/+$/, '')}/${path}`;
}
