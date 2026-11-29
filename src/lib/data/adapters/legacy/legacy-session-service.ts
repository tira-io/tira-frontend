/**
 * `SessionService` for the current TIRA API, where Discourse (with the Disraptor plugin) signs
 * users in and Django only reads the headers Disraptor adds.
 *
 * Quirks handled here:
 * - `/api/role` names a role (`admin`, `participant`, `user`, `guest`), not the teams of the user,
 *   so `teams` is always empty. The team for a task comes from the submission service.
 * - The sign-in and sign-out URLs come from `/.well-known/tira/client` and have no trailing slash,
 *   although the old frontend appends `session/…` directly. Here they are joined with a `/`.
 * - Discourse's sign-in page cannot return to a page of this frontend, so `returnTo` is ignored.
 * - Signing out is a Discourse call (`DELETE …/session/{username}` with Discourse's own CSRF
 *   token), so it needs the Discourse cookie: the frontend must be on the same site as Discourse
 *   (e.g. `app.tira.io`), and on another origin Discourse must allow it with CORS.
 * - The session is Discourse's `_t` cookie, which the browser sends itself (`credentials:
 *   'include'`). The frontend never reads, stores or forwards it.
 */
import { DataSourceError, kindForStatus } from '../../errors.ts';
import { assertOk, createHttpClient, type Fetch, type JsonResponse } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { once } from '../../internal/once.ts';
import { GUEST, type SessionService } from '../../session-service.ts';
import { legacyErrorMessage } from './envelope.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
export const LEGACY_SESSION_ENDPOINTS = {
	/** E1 */ wellKnown: '/.well-known/tira/client',
	/** E3 */ role: '/api/role',
	/** E4 (Discourse), below the `api` URL */ discourseCsrf: 'session/csrf',
	/** E5 (Discourse), below the `logout` URL */ discourseSession: 'session/{username}'
} as const;

const SIGNED_IN_ROLES = new Set(['admin', 'participant', 'user']);

export interface LegacySessionOptions {
	readonly baseUrl: string;
	readonly fetch: Fetch;
}

export function createLegacySessionService({
	baseUrl,
	fetch
}: LegacySessionOptions): SessionService {
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include' });

	function checked(response: JsonResponse): JsonResponse {
		assertOk(response, legacyErrorMessage);
		return response;
	}

	const wellKnown = once(async () => {
		const response = checked(await http.get(LEGACY_SESSION_ENDPOINTS.wellKnown));
		const json = JsonObject.from(response.body, response.label);
		return {
			api: json.nonEmptyString('api'),
			login: json.nonEmptyString('login'),
			logout: json.nonEmptyString('logout')
		};
	});

	/** The username of the last `getViewer()`, which signing out needs. */
	let username: string | undefined;

	return {
		async getViewer() {
			const response = checked(await http.get(LEGACY_SESSION_ENDPOINTS.role));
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

		async startLogin() {
			return (await wellKnown()).login;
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
