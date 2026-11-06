/**
 * Parsers for the data source settings in `src/env.ts`. They run when the app is built or the dev
 * server starts, so a typo fails immediately with a clear message instead of at the first request.
 */

/**
 * - `file`: a JSON snapshot from `mock-data/`, for working on the frontend without a backend.
 * - `legacy`: the current TIRA API (`current_tira_frontend_specification.yml`).
 * - `v1`: the planned TIRA 1.0 REST API (`v1 target specification` in `new_merged_tira_specification.yml`).
 */
export const DATA_SOURCE_KINDS = ['file', 'legacy', 'v1'] as const;
export type DataSourceKind = (typeof DATA_SOURCE_KINDS)[number];

export const DEFAULT_DATA_SOURCE: DataSourceKind = 'file';
export const DEFAULT_DATA_FILE = 'default.json';

export function parseDataSourceKind(value: string | undefined): DataSourceKind {
	const normalized = value?.trim().toLowerCase();
	if (!normalized) return DEFAULT_DATA_SOURCE;
	if ((DATA_SOURCE_KINDS as readonly string[]).includes(normalized)) {
		return normalized as DataSourceKind;
	}
	throw new Error(`must be one of ${DATA_SOURCE_KINDS.join(', ')}, got "${value}"`);
}

/**
 * The API's base URL: an absolute http(s) URL (`https://www.tira.io`) or a path on the frontend's
 * origin (`/tira`). Empty means the frontend's origin, e.g. behind the dev server proxy.
 * Returned without trailing slash.
 */
export function parseApiUrl(value: string | undefined): string {
	const trimmed = value?.trim() ?? '';
	if (!trimmed) return '';
	if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed.replace(/\/+$/, '');

	let url: URL;
	try {
		url = new URL(trimmed);
	} catch {
		throw new Error(`must be an http(s) URL or a path starting with "/", got "${value}"`);
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error(`must use http or https, got "${url.protocol}"`);
	}
	if (url.search || url.hash) throw new Error('must not contain a query or fragment');
	return url.href.replace(/\/+$/, '');
}

/** Name of a JSON file in `mock-data/`. The `.json` extension is optional. */
export function parseDataFileName(value: string | undefined): string {
	const trimmed = value?.trim();
	if (!trimmed) return DEFAULT_DATA_FILE;
	const name = trimmed.endsWith('.json') ? trimmed : `${trimmed}.json`;
	if (!/^[\w.-]+\.json$/.test(name) || name.startsWith('.')) {
		throw new Error(`must be a file name in mock-data/ like "default.json", got "${value}"`);
	}
	return name;
}
