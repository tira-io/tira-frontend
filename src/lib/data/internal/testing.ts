/** Test helpers: a fake `fetch` that answers from a handler and records the requests, and a storage. */
import type { Fetch } from './http.ts';

export const TEST_BASE_URL = 'https://tira.test';

export function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

/** Returns a storage like `localStorage`, empty at first, the way the code under test asks for it. */
export function memoryStorage(): () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
	const items = new Map<string, string>();
	const storage = {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	};
	return () => storage;
}

export interface RecordedRequest {
	readonly url: URL;
	readonly method: string;
	readonly headers: Headers;
	readonly body: BodyInit | null | undefined;
	readonly credentials: RequestCredentials | undefined;
}

export function fakeFetch(
	handler: (url: URL, request: RecordedRequest) => Response | Promise<Response>
): Fetch & {
	urls: URL[];
	requests: RecordedRequest[];
	paths: () => string[];
} {
	const urls: URL[] = [];
	const requests: RecordedRequest[] = [];
	const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		const request = {
			url,
			method: init?.method ?? 'GET',
			headers: new Headers(init?.headers),
			body: init?.body,
			credentials: init?.credentials
		};
		urls.push(url);
		requests.push(request);
		return handler(url, request);
	};
	return Object.assign(fetch, {
		urls,
		requests,
		/** Requested paths with decoded query, e.g. `/v1/tasks?limit=3`. */
		paths: () => urls.map((url) => decodeURIComponent(url.pathname + url.search))
	});
}
