/**
 * What to tell an organizer when a change was not saved. The backend's own message is kept at the
 * end, because it often says exactly what to fix (e.g. a duplicate ID).
 */
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { DataSourceError } from '#lib/data/errors.ts';

export function describeFailure(reason: unknown): string {
	if (!(reason instanceof DataSourceError)) {
		return `Something went wrong: ${reason instanceof Error ? reason.message : String(reason)}`;
	}
	switch (reason.kind) {
		case 'unauthorized':
			return 'Your session has ended. Sign in again in another tab, then try again.';
		case 'forbidden':
			return 'You may not change this. Ask the TIRA admins for access.';
		case 'network':
			return 'TIRA could not be reached. Check your connection and try again.';
		case 'not-found':
			return 'This no longer exists. Reload the page to see the current state.';
		default:
			return `TIRA did not save the change. ${reason.message}`;
	}
}

/** Whether a failure means the session has ended, so the page should check who is signed in. */
export function isSignedOut(reason: unknown): boolean {
	return reason instanceof DataSourceError && reason.kind === 'unauthorized';
}
