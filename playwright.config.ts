import { defineConfig } from '@playwright/test';

export default defineConfig({
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	webServer: {
		command: 'npm run build && npm run preview',
		port: 4173,
		timeout: 240_000,
		env: { TIRA_DATA_SOURCE: 'file', TIRA_DATA_FILE: 'default.json', TIRA_DEV_PROXY: '' }
	},
	testMatch: '**/*.e2e.{ts,js}'
});
