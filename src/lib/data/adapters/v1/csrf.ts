/**
 * The CSRF token for the session-authenticated writes of the v1 API.
 *
 * It is read from a response body (PROPOSAL A4), not from the `csrftoken` cookie: a frontend on
 * another origin of the same site (`app.tira.io` for an API on `www.tira.io`) cannot read that
 * cookie, and widening it with `CSRF_COOKIE_DOMAIN` would hand it to every subdomain. Django still
 * checks it, together with the `Origin` header against `CSRF_TRUSTED_ORIGINS`.
 */
import { assertOk, type HttpClient } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { resettableOnce, type ResettableOnce } from '../../internal/once.ts';
import { problemMessage } from './problem.ts';

/** PROPOSAL A4: `{ csrfToken }` for the current session; also answers guests. */
export const V1_CSRF_ENDPOINT = '/v1/auth/csrf';

/** Loads the token on the first write and again after the backend refused it. */
export function v1CsrfToken(http: HttpClient): ResettableOnce<string> {
	return resettableOnce(async () => {
		const response = await http.get(V1_CSRF_ENDPOINT);
		assertOk(response, problemMessage);
		return JsonObject.from(response.body, response.label).nonEmptyString('csrfToken');
	});
}
