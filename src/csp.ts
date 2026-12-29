/**
 * Content Security Policy of the built site. SvelteKit writes it as a `<meta http-equiv>` tag into
 * every HTML file (prerendered pages and the SPA fallback) and adds the hashes of its own inline
 * scripts, so the static files carry their policy without help from the web server.
 *
 * A meta tag cannot set `frame-ancestors`, so the server adds that header (see docs/deployment.md).
 */
import type { sveltekit } from '@sveltejs/kit/vite';

type KitOptions = NonNullable<Parameters<typeof sveltekit>[0]>;
type CspDirectives = NonNullable<NonNullable<KitOptions['csp']>['directives']>;
type Source = NonNullable<CspDirectives['connect-src']>[number];

/**
 * @param apiUrls `TIRA_API_URL`, `TIRA_LEGACY_API_URL` and `TIRA_ARCHIVE_URL` as returned by
 *   `parseApiUrl`: each empty, a path, or an absolute URL whose origin may then be called.
 */
export function cspDirectives(...apiUrls: string[]): CspDirectives {
	// An origin parsed by `URL` is a valid host source.
	const api = [
		...new Set(
			apiUrls.filter((url) => /^https?:\/\//.test(url)).map((url) => new URL(url).origin as Source)
		)
	];
	return {
		'default-src': ['self'],
		'script-src': ['self'],
		// The APIs, nothing else: neither data nor the access token may leave for another host, even if
		// a script is injected.
		'connect-src': ['self', ...api],
		// Avatars come from the forum or its CDN; `blob:` and `data:` for chart export and icons.
		'img-src': ['self', 'data:', 'blob:', 'https:'],
		'font-src': ['self', 'data:'],
		// Style attributes (e.g. in app.html and Svelte's `style:`) cannot be hashed.
		'style-src': ['self', 'unsafe-inline'],
		'object-src': ['none'],
		'base-uri': ['self'],
		'form-action': ['self'],
		'frame-src': ['none'],
		'worker-src': ['none'],
		'manifest-src': ['self']
	};
}
