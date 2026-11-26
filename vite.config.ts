import { defineConfig } from 'vitest/config';
import { loadEnv, type ProxyOptions } from 'vite';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

const { TIRA_DEV_PROXY } = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), 'TIRA_');
const proxy: Record<string, ProxyOptions> | undefined = TIRA_DEV_PROXY
	? {
			'^/(api|v1|\\.well-known)/|^/(info|health)(\\?|$)': {
				target: TIRA_DEV_PROXY,
				changeOrigin: true,
				secure: !isLoopback(TIRA_DEV_PROXY),
				// Session and CSRF cookies of the backend are stored for the dev server's host.
				cookieDomainRewrite: ''
			}
		}
	: undefined;

function isLoopback(url: string): boolean {
	const { hostname } = new URL(url);
	return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost');
}

export default defineConfig({
	server: { proxy },
	preview: { proxy },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Static export for GitHub Pages. Unknown URLs fall back to 404.html, which GitHub Pages serves for them.
			adapter: adapter({ fallback: '404.html' }),

			// GitHub Pages serves project sites below /<repository>, so CI passes it as BASE_PATH.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}`, relative: false }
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
