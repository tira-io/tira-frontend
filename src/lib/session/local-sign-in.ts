/**
 * Signing in from a development server. A backend returns to the one frontend it knows after
 * signing in, so the sign-in of the live system leads to www.tira.io and never back to `localhost`.
 */
import { isLoopback } from '#lib/data/config.ts';

/**
 * The host of the sign-in at `signInUrl` if it does not return to the page at `pageUrl`, because
 * only the page is local; else `undefined`. A local backend works, whatever its port.
 */
export function unreachableSignInHost(signInUrl: string, pageUrl: string): string | undefined {
	const signIn = new URL(signInUrl, pageUrl);
	return isLoopback(pageUrl) && !isLoopback(signIn.href) ? signIn.host : undefined;
}
