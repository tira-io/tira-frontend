import { DataSourceError, kindForStatus } from '../errors.ts';
import { readProblem } from './problem.ts';

export type Fetch = typeof globalThis.fetch;

export type QueryParams = Readonly<Record<string, string | number | undefined>>;

export interface JsonResponse {
	readonly status: number;
	/** Parsed JSON; the raw text if the response is not JSON; `undefined` if it is empty. */
	readonly body: unknown;
	/** `GET <path>`, to prefix error messages. */
	readonly label: string;
	/** The `X-Request-ID` response header, if the backend sends one. */
	readonly requestId?: string;
}

/** What can be sent as a request body: a form (files) or a JSON value. */
export type RequestBody = FormData | Readonly<Record<string, unknown>>;

export interface RequestOptions {
	readonly query?: QueryParams;
	readonly body?: RequestBody;
	/** Extra headers, e.g. `X-CSRFToken`. */
	readonly headers?: Readonly<Record<string, string>>;
	/** Overrides the client's timeout, e.g. for uploads and long-running backend operations. */
	readonly timeoutMs?: number;
}

export interface HttpClient {
	/** Sends a GET request. Resolves for every HTTP status; rejects only if there is no response. */
	get(
		path: string,
		query?: QueryParams,
		options?: Pick<RequestOptions, 'timeoutMs'>
	): Promise<JsonResponse>;
	/** Sends a POST request, as multipart for a `FormData` body, as JSON otherwise. Same contract as `get`. */
	post(path: string, options?: RequestOptions): Promise<JsonResponse>;
}

export interface HttpClientOptions {
	/** Absolute URL or path prefix of the API, without trailing slash. `''` is the frontend's origin. */
	readonly baseUrl: string;
	/** In a `load` function, pass SvelteKit's `fetch`. */
	readonly fetch: Fetch;
	readonly timeoutMs?: number;
	/**
	 * Whether the browser sends cookies. `same-origin` (default) is enough for public data.
	 * Requests on behalf of the signed-in user use `include`, so the session cookie also reaches an
	 * API on another origin of the same site (e.g. `api.tira.io` for a frontend on `tira.io`).
	 */
	readonly credentials?: RequestCredentials;
	/** The CSRF token of the session, sent as `X-CSRFToken` with every request that is not a GET. */
	readonly csrfToken?: () => string | undefined;
}

const DEFAULT_TIMEOUT_MS = 20_000;

export function createHttpClient({
	baseUrl,
	fetch,
	timeoutMs: defaultTimeoutMs = DEFAULT_TIMEOUT_MS,
	credentials = 'same-origin',
	csrfToken
}: HttpClientOptions): HttpClient {
	async function request(
		method: 'GET' | 'POST',
		path: string,
		{ query, body, headers: extraHeaders, timeoutMs = defaultTimeoutMs }: RequestOptions = {}
	): Promise<JsonResponse> {
		const label = `${method} ${path}`;
		const headers: Record<string, string> = { Accept: 'application/json' };
		const csrf = method === 'GET' ? undefined : csrfToken?.();
		if (csrf) headers['X-CSRFToken'] = csrf;
		Object.assign(headers, extraHeaders);
		let payload: BodyInit | undefined;
		if (body instanceof FormData) {
			payload = body; // The browser sets the multipart content type with its boundary.
		} else if (body) {
			headers['Content-Type'] = 'application/json';
			payload = JSON.stringify(body);
		}

		let response: Response;
		try {
			response = await fetch(buildUrl(baseUrl, path, query), {
				method,
				headers,
				body: payload,
				credentials,
				signal: AbortSignal.timeout(timeoutMs)
			});
		} catch (cause) {
			const reason =
				cause instanceof Error && cause.name === 'TimeoutError'
					? `no response within ${timeoutMs / 1000} s`
					: // Browsers hide the reason from scripts; the console shows it.
						'the request failed (backend unreachable, CORS not allowed for this origin, or untrusted certificate � see the browser console)';
			throw new DataSourceError('network', `${label}: ${reason}`, { cause });
		}
		return {
			status: response.status,
			body: await readBody(response, label),
			label,
			requestId: response.headers.get('x-request-id') ?? undefined
		};
	}

	return {
		get: (path, query, options) => request('GET', path, { ...options, query }),
		post: (path, options) => request('POST', path, options)
	};
}

/**
 * Reads Django's CSRF cookie (`csrftoken`, readable by scripts by design). It is only there if the
 * API sets it for the frontend's site: same origin, or `CSRF_COOKIE_DOMAIN` covering both hosts.
 */
export function csrfTokenFromCookie(name = 'csrftoken'): string | undefined {
	if (typeof document === 'undefined') return undefined;
	for (const part of document.cookie.split(';')) {
		const [key, ...value] = part.trim().split('=');
		if (key === name) return decodeURIComponent(value.join('='));
	}
	return undefined;
}

/**
 * Joins base URL, path and query. Query keys are used verbatim, so OpenAPI `deepObject`
 * parameters can be passed as `{ 'filter[taskId]': id }`.
 */
export function buildUrl(baseUrl: string, path: string, query: QueryParams = {}): string {
	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (value !== undefined) search.set(key, String(value));
	}
	const queryString = search.size > 0 ? `?${search}` : '';
	return `${baseUrl.replace(/\/+$/, '')}${path}${queryString}`;
}

/**
 * Fills an OpenAPI path template like `/v1/tasks/{taskId}`. Keeping the endpoints written exactly
 * as in the specification makes them easy to look up and lets tests check them against it.
 */
export function expandPath(template: string, params: Readonly<Record<string, string>>): string {
	return template.replace(/\{(\w+)\}/g, (_, name: string) => {
		const value = params[name];
		if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${template}`);
		return encodeURIComponent(value);
	});
}

/**
 * Throws a `DataSourceError` for a non-2xx response.
 * `describe` extracts the backend's error message from the body, if there is one.
 */
export function assertOk(
	response: JsonResponse,
	describe: (body: unknown) => string | undefined = () => undefined
): void {
	if (response.status >= 200 && response.status < 300) return;
	const detail = describe(response.body);
	throw new DataSourceError(
		kindForStatus(response.status),
		`${response.label}: HTTP ${response.status}${detail ? ` – ${detail}` : ''}`,
		{ status: response.status, problem: readProblem(response.body, response.requestId) }
	);
}

async function readBody(response: Response, label: string): Promise<unknown> {
	let text: string;
	try {
		text = await response.text();
	} catch (cause) {
		throw new DataSourceError('network', `${label}: the response could not be read`, { cause });
	}
	if (!text) return undefined;

	// Some endpoints send JSON as text/html, so only trust the content type to rule JSON in.
	const contentType = response.headers.get('content-type') ?? '';
	const looksLikeJson = contentType.includes('json') || /^\s*[[{]/.test(text);
	if (!looksLikeJson) return text;

	try {
		return JSON.parse(text);
	} catch (cause) {
		if (!contentType.includes('json')) return text;
		throw new DataSourceError('invalid-response', `${label}: the response is not valid JSON`, {
			status: response.status,
			cause
		});
	}
}
