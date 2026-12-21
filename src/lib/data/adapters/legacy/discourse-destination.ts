/**
 * Where Discourse sends a user after signing in: the page in its `destination_url` cookie, which
 * Discourse reads after the login and then deletes. The legacy sign-in sets it, so users come back
 * to the page they signed in from instead of the forum.
 *
 * Discourse only sees the cookie if it is set for its host:
 * - Frontend and Discourse on one origin (the frontend served through Disraptor, like the old one):
 *   a cookie of this host with the path, the case Discourse supports best.
 * - On two hosts of one site (`app.tira.io`, `forum.tira.io`): a cookie for the shared parent
 *   domain (`tira.io`) with the absolute URL of the page. Discourse versions before the fix of
 *   meta.discourse.org topic 109755 drop the host of absolute URLs and return to the forum.
 * - Hosts without a shared parent (e.g. `localhost` and `forum.tira.io`): no cookie can reach
 *   Discourse, so none is set and Discourse stays on the forum.
 *
 * The cookie expires after ten minutes, so an abandoned sign-in does not send a later forum login
 * here; it is also removed once the user is back and signed in.
 */
import { safeReturnPath } from '../../session-service.ts';

export const DESTINATION_COOKIE = 'destination_url';
const MAX_AGE_SECONDS = 10 * 60;

interface Target {
	readonly value: string;
	readonly domain?: string;
	readonly secure: boolean;
}

function targetOf(returnTo: string, frontendUrl: string, loginUrl: string): Target | undefined {
	let frontend: URL;
	let login: URL;
	try {
		frontend = new URL(frontendUrl);
		login = new URL(loginUrl);
	} catch {
		return undefined;
	}
	const path = safeReturnPath(returnTo);
	const secure = frontend.protocol === 'https:';
	if (frontend.origin === login.origin) return { value: path, secure };
	const domain = sharedDomain(frontend.hostname, login.hostname);
	return domain ? { value: `${frontend.origin}${path}`, domain, secure } : undefined;
}

/**
 * The parent domain both hosts belong to, e.g. `tira.io` for `app.tira.io` and `forum.tira.io`;
 * `undefined` without one of at least two labels, or for IP addresses. (Browsers also refuse a
 * cookie for a public suffix such as `co.uk`, which then simply has no effect.)
 */
export function sharedDomain(a: string, b: string): string | undefined {
	const isIp = (host: string) => /^[\d.]+$/.test(host) || host.includes(':');
	if (isIp(a) || isIp(b)) return undefined;
	const left = a.toLowerCase().split('.').reverse();
	const right = b.toLowerCase().split('.').reverse();
	const shared: string[] = [];
	for (let i = 0; i < Math.min(left.length, right.length) && left[i] === right[i]; i++) {
		shared.push(left[i]);
	}
	return shared.length >= 2 ? shared.reverse().join('.') : undefined;
}

function serialize({ domain, secure }: Omit<Target, 'value'>, value: string, maxAge: number) {
	return [
		`${DESTINATION_COOKIE}=${encodeURIComponent(value)}`,
		'Path=/',
		`Max-Age=${maxAge}`,
		'SameSite=Lax',
		...(domain ? [`Domain=${domain}`] : []),
		...(secure ? ['Secure'] : [])
	].join('; ');
}

/**
 * The cookie (in `document.cookie` form) that makes Discourse at `loginUrl` return to `returnTo`,
 * a path of the frontend at `frontendUrl`; `undefined` if Discourse could not read it.
 */
export function destinationCookie(
	returnTo: string,
	frontendUrl: string,
	loginUrl: string
): string | undefined {
	const target = targetOf(returnTo, frontendUrl, loginUrl);
	return target && serialize(target, target.value, MAX_AGE_SECONDS);
}

/** The cookie that removes the one of `destinationCookie`; `undefined` if none was set. */
export function expiredDestinationCookie(
	frontendUrl: string,
	loginUrl: string
): string | undefined {
	const target = targetOf('/', frontendUrl, loginUrl);
	return target && serialize(target, '', 0);
}
