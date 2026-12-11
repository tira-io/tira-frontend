/**
 * Content Security Policy of the built site. SvelteKit writes it as a `<meta http-equiv>` tag into
 * every HTML file (prerendered pages and the SPA fallback) and adds the hashes of its own inline
 * scripts, so the static files carry their policy without help from the web server.
 *
 * A meta tag cannot set `frame-ancestors`, so the server adds that header.
 * `'none'` for every page except the embedded charts under `/embed/`, which any site may frame.
 */
import type { sveltekit } from '@sveltejs/kit/vite';

type KitOptions = NonNullable<Parameters<typeof sveltekit>[0]>;
type CspDirectives = NonNullable<NonNullable<KitOptions['csp']>['directives']>;
type Source = NonNullable<CspDirectives['connect-src']>[number];

/**
 * @param apiUrl `TIRA_API_URL` as returned by `parseApiUrl`: empty, a path, or an absolute URL
 *   whose origin may then be called.
 */
export function cspDirectives(apiUrl: string): CspDirectives {
	// An origin parsed by `URL` is a valid host source.
	const api = /^https?:\/\//.test(apiUrl) ? [new URL(apiUrl).origin as Source] : [];
	return {
		'default-src': ['self'],
		'script-src': ['self'],
		// The API, nothing else: data must not leave for another host even if a script is injected.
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
