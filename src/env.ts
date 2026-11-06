import { defineEnvVars } from '@sveltejs/kit/env';
import { parseApiUrl, parseDataFileName, parseDataSourceKind } from '#lib/data/config.ts';

/**
 * Set these in your .env file or the environment. They are inlined at build time, so
 * a build only contains the code of the selected data source.
 */
export const variables = defineEnvVars({
	TIRA_DATA_SOURCE: {
		public: true,
		static: true,
		description:
			'Source of data for frontend. Option include: `file` (default, JSON in mock-data/), `legacy` (current TIRA API) or `v1` (TIRA 1.0 API).',
		schema: parseDataSourceKind
	},
	TIRA_API_URL: {
		public: true,
		static: true,
		description:
			'Base URL of the TIRA API for `legacy` and `v1`, e.g. https://www.tira.io. Empty (default) means the origin of the frontend, e.g. with TIRA_DEV_PROXY.',
		schema: parseApiUrl
	},
	TIRA_DATA_FILE: {
		public: true,
		static: true,
		description: 'File in mock-data/ that the `file` data source reads. Default: default.json.',
		schema: parseDataFileName
	}
});
