import { isRecord } from './json.ts';

/**
 * What a backend says about a failed request, reduced to what the UI shows and named like the problem
 * details of RFC 9457 (https://www.rfc-editor.org/rfc/rfc9457).
 *
 * Read from every non-2xx response, whatever the adapter: the v1 API sends JSON:API errors
 * (`{ errors: [{ title, detail }] }`, https://jsonapi.org/format/#errors), and the legacy API's DRF
 * bodies (`{ detail }`) fit the shape of RFC 9457. Missing members stay `undefined`, so the error page
 * falls back to its own text.
 */
export interface ProblemDetails {
	/** Short summary of the problem type, e.g. "Not Found". */
	readonly title?: string;
	/** Explanation of this occurrence, meant to help the user. */
	readonly detail?: string;
	/** URI of this occurrence. */
	readonly instance?: string;
	/** ID to quote when reporting the problem (extension member or `X-Request-ID` header). */
	readonly requestId?: string;
}

/** Extension members that carry a request ID; RFC 9457 does not standardize a name. */
const REQUEST_ID_MEMBERS = ['requestId', 'request_id', 'traceId', 'trace_id'] as const;

/**
 * Extracts the problem details of an error body. `requestIdHeader` is the response's
 * `X-Request-ID`, used if the body does not name a request ID itself.
 */
export function readProblem(body: unknown, requestIdHeader?: string): ProblemDetails | undefined {
	const record = isRecord(body) ? body : {};
	const errors = Array.isArray(record.errors) ? record.errors.filter(isRecord) : [];
	const problem: ProblemDetails = {
		title: text(record.title) ?? errors.map(({ title }) => text(title)).find(Boolean),
		detail:
			text(record.detail) ?? text(errors.flatMap(({ detail }) => text(detail) ?? []).join(' ')),
		instance: text(record.instance),
		requestId:
			REQUEST_ID_MEMBERS.map((name) => text(record[name])).find(Boolean) ?? text(requestIdHeader)
	};
	return Object.values(problem).some(Boolean) ? problem : undefined;
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
