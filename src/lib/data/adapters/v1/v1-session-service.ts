/**
 * `SessionService` for the planned TIRA 1.0 REST API.
 *
 * Signing in is done by the backend: it sends the browser through DiscourseConnect and sets an
 * HttpOnly session cookie. The frontend only links to it and never sees a secret or a token. The
 * endpoints marked `PROPOSAL` are described in `docs/v1-submission-api-proposal.md`.
 */
import { assertOk, buildUrl, createHttpClient, type Fetch } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import {
	GUEST,
	safeReturnPath,
	type SessionService,
	type SignedInUser
} from '../../session-service.ts';
import { V1_CSRF_ENDPOINT, v1CsrfToken } from './csrf.ts';
import { problemMessage } from './problem.ts';

/** The endpoints this adapter uses, written as in the specification or the proposal. */
export const V1_SESSION_ENDPOINTS = {
	/** V31; the fields beyond `username` are PROPOSAL A3. */
	user: '/v1/user',
	/** PROPOSAL A1: signs in through DiscourseConnect, then redirects to `next`. */
	login: '/v1/auth/login',
	/** PROPOSAL A2: ends the session. */
	logout: '/v1/auth/logout',
	/** PROPOSAL A4: the CSRF token of the session. */
	csrf: V1_CSRF_ENDPOINT
} as const;

export interface V1SessionOptions {
	readonly baseUrl: string;
	readonly fetch: Fetch;
	/** Origin of the frontend, for the return URL of the sign-in. Default: the page's origin. */
	readonly frontendOrigin?: string;
}

export function createV1SessionService({
	baseUrl,
	fetch,
	frontendOrigin = globalThis.location?.origin
}: V1SessionOptions): SessionService {
	const publicHttp = createHttpClient({ baseUrl, fetch, credentials: 'include' });
	const csrfToken = v1CsrfToken(publicHttp);
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });

	/**
	 * The page to return to after signing in. A path if the API is on the frontend's origin; else
	 * an absolute URL, which the backend checks against its list of allowed hosts.
	 */
	function returnUrl(returnTo: string): string {
		const path = safeReturnPath(returnTo);
		if (!frontendOrigin || !/^https?:\/\//.test(baseUrl)) return path;
		return new URL(baseUrl).origin === frontendOrigin ? path : `${frontendOrigin}${path}`;
	}

	return {
		async getViewer() {
			const response = await http.get(V1_SESSION_ENDPOINTS.user);
			if (response.status === 401) return GUEST;
			assertOk(response, problemMessage);
			return toUser(JsonObject.from(response.body, response.label));
		},

		async startLogin(returnTo) {
			return buildUrl(baseUrl, V1_SESSION_ENDPOINTS.login, { next: returnUrl(returnTo) });
		},

		async logout() {
			const response = await http.post(V1_SESSION_ENDPOINTS.logout);
			// Django issues a new token with the next session.
			csrfToken.reset();
			// 401: the session had ended already, which is what logging out wants.
			if (response.status !== 401) assertOk(response, problemMessage);
		}
	};
}

function toUser(user: JsonObject): SignedInUser {
	return {
		kind: 'user',
		username: user.nonEmptyString('username'),
		displayName: user.optionalNonEmptyString('displayName'),
		avatarUrl: httpUrlOrUndefined(user.optionalString('avatarUrl')),
		admin: user.optionalBoolean('admin') ?? false,
		teams: user.nonEmptyStrings('teams'),
		organizerOf: user.nonEmptyStrings('organizerOf')
	};
}
