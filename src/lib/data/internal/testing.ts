/** Test helpers: a fake `fetch` that answers from a handler and records the requested URLs. */
import type { Fetch } from './http.ts';

export const TEST_BASE_URL = 'https://tira.test';

export function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

export function fakeFetch(handler: (url: URL) => Response | Promise<Response>): Fetch & {
	urls: URL[];
	paths: () => string[];
} {
	const urls: URL[] = [];
	const fetch = async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input));
		urls.push(url);
		return handler(url);
	};
	return Object.assign(fetch, {
		urls,
		/** Requested paths with decoded query, e.g. `/v1/tasks?limit=3`. */
		paths: () => urls.map((url) => decodeURIComponent(url.pathname + url.search))
	});
}
