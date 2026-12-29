import { defineConfig } from '@playwright/test';

export default defineConfig({
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: 'http://localhost:4173' },
	webServer: [
		{
			command: 'npm run build && npm run preview',
			port: 4173,
			timeout: 240_000,
			env: { TIRA_DATA_SOURCE: 'file', TIRA_DATA_FILE: 'default.json', TIRA_DEV_PROXY: '' }
		},
		{
			// The server of the archive and sign-in tests, which answer for all three backends.
			command: 'npm run dev -- --port 4174 --strictPort',
			port: 4174,
			timeout: 120_000,
			env: {
				TIRA_DATA_SOURCE: 'legacy',
				TIRA_API_URL: 'https://api.test',
				TIRA_LEGACY_API_URL: 'https://live.test',
				TIRA_ARCHIVE_URL: 'https://archive.test',
				TIRA_DEV_PROXY: ''
			}
		}
	],
	testMatch: '**/*.e2e.{ts,js}'
});
