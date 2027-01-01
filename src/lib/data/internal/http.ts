import { DataSourceError, kindForStatus } from '../errors.ts';
import type { AccessTokenStore } from './access-token.ts';
import type { ResettableOnce } from './once.ts';
import { readProblem } from './problem.ts';

export type Fetch = typeof globalThis.fetch;

/** Where an adapter finds its backend. */
export interface ApiOptions {
	/** Base URL of the API; empty for the origin of the frontend. */
	readonly baseUrl: string;
	readonly fetch: Fetch;
	/** Whether the browser sends cookies. Default: the adapter's own choice, usually `include`. */
	readonly credentials?: RequestCredentials;
	/** The access token to send, if there is one. */
	readonly accessToken?: Pick<AccessTokenStore, 'current' | 'discard'>;
}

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
		options?: Pick<RequestOptions, 'headers' | 'timeoutMs'>
	): Promise<JsonResponse>;
	/** Sends a POST request, as multipart for a `FormData` body, as JSON otherwise. Same contract as `get`. */
	post(path: string, options?: RequestOptions): Promise<JsonResponse>;
	/** Sends a PUT request. Same contract as `post`. */
	put(path: string, options?: RequestOptions): Promise<JsonResponse>;
	/** Sends a PATCH request. Same contract as `post`. */
	patch(path: string, options?: RequestOptions): Promise<JsonResponse>;
	/** Sends a DELETE request. Same contract as `post`. */
	delete(path: string, options?: RequestOptions): Promise<JsonResponse>;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface HttpClientOptions {
	/** Absolute URL or path prefix of the API, without trailing slash. `''` is the frontend's origin. */
	readonly baseUrl: string;
	/** In a `load` function, pass SvelteKit's `fetch`. */
	readonly fetch: Fetch;
	readonly timeoutMs?: number;
	/** What the API speaks: the `Accept` header, and the type of JSON bodies. Default: `application/json`. */
	readonly mediaType?: string;
	/**
	 * Whether the browser sends cookies. The legacy adapters use `include`: it sends the session cookie
	 * also to an API on another origin of the same site (`forum.tira.io` for a frontend on
	 * `www.tira.io`), which needs CORS with credentials there. Default: `same-origin`.
	 */
	readonly credentials?: RequestCredentials;
	/**
	 * Sends the access token with every request, if there is one. The v1 API refuses an expired token
	 * with 401 even where it answers guests. The client then forgets the token and repeats a GET once
	 * without it, so public pages stay readable when a sign-in ends.
	 */
	readonly accessToken?: Pick<AccessTokenStore, 'current' | 'discard'>;
	/**
	 * The CSRF token of the session, sent as `X-CSRFToken` with every request that is not a GET.
	 * It comes from a response body (see `resettableOnce`), never from the `csrftoken` cookie, which
	 * a frontend on another origin cannot read. If the backend refuses it, the client drops it,
	 * loads it again and repeats the request once.
	 */
	readonly csrfToken?: ResettableOnce<string>;
}

const DEFAULT_TIMEOUT_MS = 20_000;

export function createHttpClient({
	baseUrl,
	fetch,
	timeoutMs: defaultTimeoutMs = DEFAULT_TIMEOUT_MS,
	mediaType = 'application/json',
	credentials = 'same-origin',
	accessToken,
	csrfToken
}: HttpClientOptions): HttpClient {
	async function request(
		method: Method,
		path: string,
		options: RequestOptions = {},
		retried = false
	): Promise<JsonResponse> {
		const { query, body, headers: extraHeaders, timeoutMs = defaultTimeoutMs } = options;
		const label = `${method} ${path}`;
		const headers: Record<string, string> = { Accept: mediaType };
		const token = accessToken?.current();
		if (token) headers.Authorization = `Bearer ${token}`;
		const csrf = method === 'GET' || !csrfToken ? undefined : await csrfToken();
		if (csrf) headers['X-CSRFToken'] = csrf;
		Object.assign(headers, extraHeaders);
		let payload: BodyInit | undefined;
		if (body instanceof FormData) {
			payload = body; // The browser sets the multipart content type with its boundary.
		} else if (body) {
			headers['Content-Type'] = mediaType;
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
						'the request failed (backend unreachable, CORS not allowed for this origin, or untrusted certificate – see the browser console)';
			throw new DataSourceError('network', `${label}: ${reason}`, { cause });
		}
		const result: JsonResponse = {
			status: response.status,
			body: await readBody(response, label),
			label,
			requestId: response.headers.get('x-request-id') ?? undefined
		};
		if (accessToken && token && result.status === 401) {
			accessToken.discard(token);
			if (method === 'GET' && !retried) return request(method, path, options, true);
		}
		// The token expires with the session (and Django rotates it on sign-in). The refused request
		// had no effect, so it is safe to repeat it with a fresh token.
		if (csrfToken && csrf && !retried && isCsrfFailure(result)) {
			csrfToken.reset();
			return request(method, path, options, true);
		}
		return result;
	}

	return {
		get: (path, query, options) => request('GET', path, { ...options, query }),
		post: (path, options) => request('POST', path, options),
		put: (path, options) => request('PUT', path, options),
		patch: (path, options) => request('PATCH', path, options),
		delete: (path, options) => request('DELETE', path, options)
	};
}

/**
 * Whether the backend refused the request because of the CSRF token: Django's error page
 * ("CSRF verification failed") or DRF's `{"detail": "CSRF Failed: …"}`, always with HTTP 403.
 */
export function isCsrfFailure({ status, body }: Pick<JsonResponse, 'status' | 'body'>): boolean {
	if (status !== 403 || body === undefined) return false;
	return /\bCSRF\b/i.test(typeof body === 'string' ? body : JSON.stringify(body));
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
 * as in the specification makes them easy to look up there.
 */
export function expandPath(template: string, params: Readonly<Record<string, string>>): string {
	return template.replace(/\{(\w+)\}/g, (_, name: string) => {
		const value = params[name];
		if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${template}`);
		return encodeURIComponent(value);
	});
}

/**
 * Returns a 2xx response and throws a `DataSourceError` for any other.
 * `describe` extracts the backend's error message from the body, if there is one. By default, that is
 * the one of the problem details.
 */
export function assertOk(
	response: JsonResponse,
	describe?: (body: unknown) => string | undefined
): JsonResponse {
	if (response.status >= 200 && response.status < 300) return response;
	const problem = readProblem(response.body, response.requestId);
	const detail = describe ? describe(response.body) : (problem?.detail ?? problem?.title);
	throw new DataSourceError(
		kindForStatus(response.status),
		`${response.label}: HTTP ${response.status}${detail ? ` – ${detail}` : ''}`,
		{ status: response.status, problem }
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
