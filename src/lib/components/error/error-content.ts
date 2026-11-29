import { isHttpError } from '@sveltejs/kit';
import type { DataSourceErrorKind } from '#lib/data/index.ts';
import { REPOSITORY_URL } from '#lib/links.ts';

export type TraceState = 'ok' | 'failed' | 'skipped';

export interface TraceStep {
	readonly label: string;
	readonly state: TraceState;
	/** Short result, e.g. `OK`, `404` or `Not reached`. */
	readonly result: string;
}

export interface ErrorText {
	readonly title: string;
	readonly description: string;
}

const STEP_LABELS = [
	'Request received',
	'Access checked',
	'Resource located',
	'Response sent'
] as const;

/**
 * The step at which a request stopped, shown as a trace: earlier steps passed, later ones were not
 * reached. Derived from the status, because the backend does not report its steps.
 */
export function buildTrace(status: number, kind?: DataSourceErrorKind): TraceStep[] {
	const failedAt = failedStep(status, kind);
	const failedResult = kind === 'network' ? 'No response' : String(status);
	return STEP_LABELS.map((label, index) => {
		if (index < failedAt) return { label, state: 'ok', result: 'OK' };
		if (index === failedAt) return { label, state: 'failed', result: failedResult };
		return { label, state: 'skipped', result: 'Not reached' };
	});
}

function failedStep(status: number, kind?: DataSourceErrorKind): number {
	if (kind === 'network') return 0;
	if (status === 401 || status === 403) return 1;
	if (status === 404 || status === 410) return 2;
	if (status >= 500) return 3;
	return 0;
}

/** Title and description of the error page: the backend's problem details, else a default. */
export function errorText(
	status: number,
	kind: DataSourceErrorKind | undefined,
	problem: { title?: string; detail?: string } = {}
): ErrorText {
	const fallback = defaultText(status, kind);
	return {
		title: problem.title ?? fallback.title,
		description: problem.detail ?? fallback.description
	};
}

function defaultText(status: number, kind?: DataSourceErrorKind): ErrorText {
	if (kind === 'network') {
		return {
			title: 'TIRA is not reachable',
			description: 'The server did not respond. Check your connection and try again in a moment.'
		};
	}
	switch (status) {
		case 401:
			return {
				title: 'Sign-in required',
				description: 'You need to sign in to see this page.'
			};
		case 403:
			return {
				title: 'Access denied',
				description:
					'You do not have permission to see this page. If you think you should, contact the organizers of the task.'
			};
		case 404:
		case 410:
			return {
				title: 'Page not found',
				description:
					'We could not find what you asked for. The task, run or page may have been moved, renamed or deleted, or the link contains a typo.'
			};
	}
	if (status >= 500) {
		return {
			title: 'Something went wrong',
			description:
				'The server could not complete the request. Try again in a moment. If it keeps failing, report the problem to the organizers.'
		};
	}
	return {
		title: 'Request failed',
		description: 'The request could not be completed. Check the link and try again.'
	};
}

/** Link to a prefilled GitHub issue, so the report contains the path, status and request ID. */
export function reportUrl({
	path,
	status,
	requestId
}: {
	path: string;
	status: number;
	requestId?: string;
}): string {
	const lines = [`Page: ${path}`, `Status: ${status}`];
	if (requestId) lines.push(`Request ID: ${requestId}`);
	lines.push('', 'What did you try to do?', '');
	const query = new URLSearchParams({
		title: `Error ${status} on ${path}`,
		body: lines.join('\n')
	});
	return `${REPOSITORY_URL}/issues/new?${query}`;
}

/**
 * Status and error for a promise that rejected while a page was showing its loading state, so it
 * can show the same error page as a failed `load`. Like SvelteKit, an unexpected error is a 500
 * whose message is not shown; it is logged for developers instead.
 */
export function errorFromReason(reason: unknown): { status: number; error: App.Error } {
	if (isHttpError(reason)) return { status: reason.status, error: reason.body };
	console.error(reason);
	return { status: 500, error: { status: 500, message: 'Internal Error' } };
}
