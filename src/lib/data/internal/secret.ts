/**
 * Keeps a secret that is part of a request path (e.g. the ID of an anonymous upload, which works
 * like a password) out of error messages, which name the request and may end up in error reports.
 */
import { abbreviateMiddle, ELLIPSIS } from '../../abbreviate.ts';
import { DataSourceError } from '../errors.ts';

/**
 * Runs `call` with the trimmed secret and replaces the secret in every `DataSourceError` it
 * rejects with (message and problem details) by an abbreviation.
 */
export async function withSecret<T>(
	secret: string,
	call: (secret: string) => Promise<T>
): Promise<T> {
	const trimmed = secret.trim();
	try {
		return await call(trimmed);
	} catch (error) {
		throw error instanceof DataSourceError && trimmed ? redact(error, trimmed) : error;
	}
}

/** A copy of `error` with `secret` (also URL-encoded) replaced; short secrets become `…`. */
export function redact(error: DataSourceError, secret: string): DataSourceError {
	const short = secret.length < 24 ? ELLIPSIS : abbreviateMiddle(secret, 9);
	const forms = [...new Set([secret, encodeURIComponent(secret)])];
	const hide = (text: string | undefined) =>
		text === undefined
			? undefined
			: forms.reduce((result, form) => result.replaceAll(form, short), text);
	const problem = error.problem && {
		...error.problem,
		title: hide(error.problem.title),
		detail: hide(error.problem.detail),
		instance: hide(error.problem.instance)
	};
	return new DataSourceError(error.kind, hide(error.message) ?? '', {
		status: error.status,
		problem,
		// The cause of a failed request is the browser's error, which does not name the URL.
		cause: error.cause
	});
}
