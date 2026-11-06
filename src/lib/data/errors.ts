import type { ProblemDetails } from './internal/problem.ts';

/**
 * - `network`: the request did not complete (offline, DNS, CORS, timeout).
 * - `unauthorized` / `forbidden` / `not-found`: the backend refused or does not know the resource.
 * - `server`: the backend failed (5xx).
 * - `invalid-response`: the response does not match what the API specification promises.
 * - `invalid-data`: a data file does not match the snapshot format.
 * - `unexpected-status`: any other non-success HTTP status.
 */
export type DataSourceErrorKind =
	| 'network'
	| 'unauthorized'
	| 'forbidden'
	| 'not-found'
	| 'server'
	| 'invalid-response'
	| 'invalid-data'
	| 'unexpected-status';

/** The one error type a `DataSource` rejects with, whatever the backend. */
export class DataSourceError extends Error {
	override readonly name = 'DataSourceError';
	readonly kind: DataSourceErrorKind;
	/** HTTP status of the failed request, if there was a response. */
	readonly status?: number;
	/** RFC 9457 problem details from the response body, if the backend sent any. */
	readonly problem?: ProblemDetails;

	constructor(
		kind: DataSourceErrorKind,
		message: string,
		options: { status?: number; cause?: unknown; problem?: ProblemDetails } = {}
	) {
		super(message, { cause: options.cause });
		this.kind = kind;
		this.status = options.status;
		this.problem = options.problem;
	}
}

/** Maps an HTTP status to an error kind. */
export function kindForStatus(status: number): DataSourceErrorKind {
	if (status === 401) return 'unauthorized';
	if (status === 403) return 'forbidden';
	if (status === 404) return 'not-found';
	if (status >= 500) return 'server';
	return 'unexpected-status';
}
