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
			'Source of data for frontend. Options: `file` (default, JSON in mock-data/), `legacy` (current TIRA API) or `v1` (TIRA REST API v1, with the current API for what it lacks). Both sign users in through v1.',
		schema: parseDataSourceKind
	},
	TIRA_API_URL: {
		public: true,
		static: true,
		description:
			'Server of the TIRA REST API v1, e.g. https://api.tira.io (https only, except for localhost). Required for `legacy` and `v1`: both sign users in there. Also allowed by the Content Security Policy.',
		schema: parseApiUrl
	},
	TIRA_LEGACY_API_URL: {
		public: true,
		static: true,
		description:
			'Server of the current TIRA API, e.g. https://forum.tira.io (https only, except for localhost). Required for `legacy` and `v1`, unless TIRA_DEV_PROXY is set: empty then means the origin of the frontend. Also allowed by the Content Security Policy.',
		schema: parseApiUrl
	},
	TIRA_ARCHIVE_URL: {
		public: true,
		static: true,
		description:
			'Base URL of a public TIRA archive (it answers the current API, e.g. https://archive.tira.io; https only, except for localhost). If set, visitors who are not signed in read all data from it, without cookies; signed-in users and every action use the live system. Empty (default): everyone uses the live system. Ignored by the `file` source. Also allowed by the Content Security Policy.',
		schema: parseApiUrl
	},
	TIRA_DEV_PROXY: {
		public: true,
		static: true,
		description:
			'Backend that the dev server forwards the current API to (see vite.config.ts), e.g. https://forum.tira.io. The frontend only needs it to know whether the API is behind the forum. Not for deployments.',
		schema: (value) => value?.trim() ?? ''
	},
	TIRA_DATA_FILE: {
		public: true,
		static: true,
		description: 'File in mock-data/ that the `file` data source reads. Default: default.json.',
		schema: parseDataFileName
	}
});
