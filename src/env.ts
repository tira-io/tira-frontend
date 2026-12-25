import { defineEnvVars } from '@sveltejs/kit/env';
import { parseApiUrl, parseDataFileName, parseDataSourceKind } from '#lib/data/config.ts';

/**
 * Set these in your .env file or the environment.
 */
export const variables = defineEnvVars({
	TIRA_DATA_SOURCE: {
		public: true,
		static: true,
		description:
			'Source of data for frontend. Options: `file` (default, JSON in mock-data/), `legacy` (current TIRA API) or `v1` (TIRA 1.0 API).',
		schema: parseDataSourceKind
	},
	TIRA_API_URL: {
		public: true,
		static: true,
		description:
			'Base URL of the TIRA API for `legacy` and `v1`, e.g. https://forum.tira.io (https only, except for localhost). Empty (default) means the origin of the frontend, e.g. with TIRA_DEV_PROXY. Also allowed by the Content Security Policy.',
		schema: parseApiUrl
	},
	TIRA_ARCHIVE_URL: {
		public: true,
		static: true,
		description:
			'Base URL of a public TIRA archive (same API as `legacy` or `v1`, e.g. https://archive.tira.io; https only, except for localhost). If set, visitors who are not signed in read all data from it, without cookies; signed-in users and every action use TIRA_API_URL. Empty (default): everyone uses TIRA_API_URL. Ignored by the `file` source. Also allowed by the Content Security Policy.',
		schema: parseApiUrl
	},
	TIRA_DEV_PROXY: {
		public: true,
		static: true,
		description:
			'Backend that the dev server forwards the API to (see vite.config.ts), e.g. https://forum.tira.io. The frontend only needs it to know where users sign in. Not for deployments.',
		schema: (value) => value?.trim() ?? ''
	},
	TIRA_DATA_FILE: {
		public: true,
		static: true,
		description: 'File in mock-data/ that the `file` data source reads. Default: default.json.',
		schema: parseDataFileName
	}
});
