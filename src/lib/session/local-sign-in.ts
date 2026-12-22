/**
 * Signing in from a development server. The session is a cookie of the backend's host, which the
 * browser never sends to `localhost`: signing in on www.tira.io leaves the user a guest here.
 */
import { isLoopback } from '#lib/data/config.ts';

/**
 * The host of the sign-in at `signInUrl` if its session cannot reach the page at `pageUrl`, because
 * only the page is local; else `undefined`. A local backend works, whatever its port.
 */
export function unreachableSignInHost(signInUrl: string, pageUrl: string): string | undefined {
	const signIn = new URL(signInUrl, pageUrl);
	return isLoopback(pageUrl) && !isLoopback(signIn.href) ? signIn.host : undefined;
}
