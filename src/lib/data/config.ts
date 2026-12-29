/**
 * Parsers for the data source settings in `src/env.ts`. They run when the app is built or the dev
 * server starts, so a typo fails immediately with a clear message instead of at the first request.
 */

/**
 * - `file`: a JSON snapshot from `mock-data/`, for working on the frontend without a backend.
 * - `legacy`: the current TIRA API for all data; only signing in uses the v1 API.
 * - `v1`: the TIRA REST API v1 (https://docs.tira.io), and the current API for what v1 lacks.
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
 * An API's base URL: an absolute https URL (`https://api.tira.io`) or a path on the frontend's
 * origin (`/tira`). Empty means the frontend's origin, e.g. behind the dev server proxy.
 * Returned without trailing slash.
 *
 * Plain `http` is only accepted for loopback hosts: the browser sends the access token or the
 * session cookie to the API, which must not travel unencrypted (and an https page cannot call an
 * http API anyway).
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
	if (url.protocol === 'http:' && !isLoopback(url.href)) {
		throw new Error(`must use https (http only for localhost), got "${value}"`);
	}
	if (url.search || url.hash) throw new Error('must not contain a query or fragment');
	return url.href.replace(/\/+$/, '');
}

/** The settings that say where the APIs are, already parsed. */
export interface ApiSettings {
	readonly dataSource: DataSourceKind;
	/** `TIRA_API_URL` */
	readonly apiUrl: string;
	/** `TIRA_LEGACY_API_URL` */
	readonly legacyApiUrl: string;
	/** `TIRA_DEV_PROXY` */
	readonly devProxy: string;
}

/**
 * Throws if a source that reads from the APIs does not know where they are. Both API sources need
 * both URLs: users sign in through the v1 API, and only the current API has everything else.
 */
export function assertApiSettings(settings: ApiSettings): void {
	const { dataSource, apiUrl, legacyApiUrl, devProxy } = settings;
	if (dataSource === 'file') return;
	if (!apiUrl) {
		throw new Error(
			`TIRA_API_URL is missing: TIRA_DATA_SOURCE=${dataSource} needs the server of the v1 API, which signs users in, e.g. https://api.tira.io`
		);
	}
	if (!legacyApiUrl && !devProxy) {
		throw new Error(
			`TIRA_LEGACY_API_URL is missing: TIRA_DATA_SOURCE=${dataSource} needs the server of the current API, e.g. https://forum.tira.io (or TIRA_DEV_PROXY on a development server)`
		);
	}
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

/** Whether `url` points to this machine, e.g. a backend in the devcontainer. */
export function isLoopback(url: string): boolean {
	const { hostname } = new URL(url);
	return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || hostname.endsWith('.localhost');
}
