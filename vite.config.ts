import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin, type ProxyOptions } from 'vite';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import {
	assertApiSettings,
	isLoopback,
	parseApiUrl,
	parseDataSourceKind
} from './src/lib/data/config.ts';
import { cspDirectives } from './src/csp.ts';

const env = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), 'TIRA_');
const { TIRA_DEV_PROXY } = env;
const proxy: Record<string, ProxyOptions> | undefined = TIRA_DEV_PROXY
	? {
			// Everything the legacy API answers outside `/api`: uploads and software (`/task`, not the
			// app's `/tasks`), runs (`/publish`, `/blind`, `/grpc`) and linked pages (`/serp`, `/diffir`).
			// `/session` is Discourse's, for signing out.
			'^/(api|v1|tira-admin|data-download|task|publish|blind|grpc|serp|diffir|session|\\.well-known)/|^/(info|health)(\\?|$)':
				{
					target: TIRA_DEV_PROXY,
					changeOrigin: true,
					secure: !isLoopback(TIRA_DEV_PROXY),
					// The backend's cookies are stored for the dev server's host, so the API is same-origin.
					cookieDomainRewrite: ''
				}
		}
	: undefined;

/** A URL setting, checked here already because the CSP needs it before `src/env.ts` runs. */
function apiUrl(name: 'TIRA_API_URL' | 'TIRA_LEGACY_API_URL' | 'TIRA_ARCHIVE_URL'): string {
	try {
		return parseApiUrl(env[name]);
	} catch (reason) {
		throw new Error(`${name} ${reason instanceof Error ? reason.message : String(reason)}`, {
			cause: reason
		});
	}
}

/**
 * Fails early if an API is missing in the settings. Not for `vite preview`: it only serves a finished
 * build, whose settings were checked already.
 */
const checkSettings: Plugin = {
	name: 'tira-check-settings',
	apply: (_, { isPreview }) => !isPreview,
	configResolved: () =>
		assertApiSettings({
			dataSource: parseDataSourceKind(env.TIRA_DATA_SOURCE),
			apiUrl: apiUrl('TIRA_API_URL'),
			legacyApiUrl: apiUrl('TIRA_LEGACY_API_URL'),
			devProxy: TIRA_DEV_PROXY ?? ''
		})
};

export default defineConfig({
	server: {
		host: true,
		proxy,
		fs: { allow: ['data/logos'] }
	},
	preview: { host: true, proxy },
	// Imported lazily on the first PDF export, so Vite would find them only then and reload the page
	// (or a running browser test).
	optimizeDeps: { include: ['jspdf', 'svg2pdf.js'] },
	plugins: [
		checkSettings,
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Static export for GitHub Pages. Unknown URLs fall back to 404.html, which GitHub Pages serves for them.
			adapter: adapter({ fallback: '404.html' }),

			// GitHub Pages serves project sites below /<repository>, so CI passes it as BASE_PATH.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}`, relative: false },

			// Static files cannot send headers, so the policy is a meta tag in every page (see src/csp.ts).
			csp: {
				mode: 'hash',
				directives: cspDirectives(
					apiUrl('TIRA_API_URL'),
					apiUrl('TIRA_LEGACY_API_URL'),
					apiUrl('TIRA_ARCHIVE_URL')
				)
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }],
						// Desktop layout by default; tests of the phone layout set `page.viewport()` themselves.
						viewport: { width: 1280, height: 800 }
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
