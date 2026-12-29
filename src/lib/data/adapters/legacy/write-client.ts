/**
 * What the services that act for the signed-in user (submissions, administration) share on the
 * legacy API: reading responses that may be a refusal in disguise, and the CSRF token.
 *
 * - "Forbidden" is HTTP 405, and a guest on a protected endpoint is redirected to the login page,
 *   which arrives as HTML.
 * - Errors are mostly HTTP 200 with `status: 1` in the envelope.
 * - The backend knows the user by the cookie of the forum, which the browser only sends with
 *   `credentials: 'include'` (the default).
 * - Endpoints that are not `@csrf_exempt` need the Django CSRF token from `/api/role` as
 *   `X-CSRFToken`, and the `csrftoken` cookie, which comes along the same way. On another origin, Django must list the frontend in
 *   `CSRF_TRUSTED_ORIGINS`, because it compares the `Origin` header.
 */
import { DataSourceError } from '../../errors.ts';
import {
	assertOk,
	createHttpClient,
	type ApiOptions,
	type HttpClient,
	type JsonResponse
} from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { resettableOnce } from '../../internal/once.ts';
import { decodeEnvelope, legacyErrorMessage, type LegacyEnvelope } from './envelope.ts';

/** The endpoints this module uses, written exactly as in the specification. */
const LEGACY_WRITE_ENDPOINTS = {
	/** E3, which also hands out the CSRF token. */
	role: '/api/role'
} as const;

export interface LegacyWriteClient {
	/** For reads and `@csrf_exempt` endpoints. */
	readonly http: HttpClient;
	/** For endpoints that enforce CSRF; fetches the token with the first request. */
	readonly protectedHttp: HttpClient;
	/** Turns everything that is not a successful response into a `DataSourceError`. */
	checked(response: JsonResponse): JsonResponse;
	/** The envelope of a response; rejects if the backend reports a failure in it. */
	successEnvelope(response: JsonResponse): { envelope: LegacyEnvelope; label: string };
}

export function createLegacyWriteClient({
	baseUrl,
	fetch,
	credentials = 'include'
}: ApiOptions): LegacyWriteClient {
	const http = createHttpClient({ baseUrl, fetch, credentials });

	function checked(response: JsonResponse): JsonResponse {
		if (response.status === 405) {
			throw new DataSourceError('forbidden', `${response.label}: access denied (HTTP 405)`, {
				status: 405
			});
		}
		assertOk(response, legacyErrorMessage);
		// A guest is redirected to the login page; `fetch` follows it and receives HTML.
		if (typeof response.body === 'string' && /^\s*</.test(response.body)) {
			throw new DataSourceError(
				'unauthorized',
				`${response.label}: the backend answered with a page instead of data (not signed in?)`
			);
		}
		return response;
	}

	function successEnvelope(response: JsonResponse): { envelope: LegacyEnvelope; label: string } {
		const envelope = decodeEnvelope(checked(response).body, response.label);
		if (envelope.failed) {
			throw new DataSourceError(
				'server',
				`${response.label}: ${envelope.message ?? 'the backend reported a failure'}`,
				{ status: response.status }
			);
		}
		return { envelope, label: response.label };
	}

	/** The CSRF token of the session, fetched when the first protected request needs it. */
	const csrfToken = resettableOnce(async () => {
		const response = await http.get(LEGACY_WRITE_ENDPOINTS.role);
		return JsonObject.from(checked(response).body, response.label).nonEmptyString('csrf');
	});
	const protectedHttp = createHttpClient({ baseUrl, fetch, credentials, csrfToken });

	return { http, protectedHttp, checked, successEnvelope };
}
