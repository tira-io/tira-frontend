/**
 * Who uses the frontend, and signing in and out.
 *
 * The backend decides who is signed in (an HttpOnly session cookie the frontend never reads) and
 * what they may do. The frontend uses the viewer only to shape the page: show "Sign in" or the
 * account menu, hide actions a guest cannot take. Every request is still checked by the backend.
 */

/** Nobody is signed in. */
export interface Guest {
	readonly kind: 'guest';
}

/** A signed-in user, with the roles the backend derived from their groups. */
export interface SignedInUser {
	readonly kind: 'user';
	readonly username: string;
	readonly displayName?: string;
	/** An http(s) URL of the user's picture. */
	readonly avatarUrl?: string;
	readonly admin: boolean;
	/** IDs of the teams the user is a member of (legacy: "VMs"). */
	readonly teams: readonly string[];
	/** IDs of the organizers the user organizes tasks for. */
	readonly organizerOf: readonly string[];
}

export type Viewer = Guest | SignedInUser;

export const GUEST: Guest = Object.freeze({ kind: 'guest' });

/**
 * Implemented once per backend, selected like the data source with `getSessionService()`.
 * Rejects with a `DataSourceError` on failure.
 */
export interface SessionService {
	/** Who is signed in. Resolves to `GUEST` if nobody is; rejects only if the backend fails. */
	getViewer(): Promise<Viewer>;

	/**
	 * Starts signing in. Resolves to the URL to navigate to (the backend's sign-in, which returns
	 * to `returnTo` afterwards), or `undefined` if the service signed in without leaving the page.
	 *
	 * @param returnTo Path on this site, with query, e.g. `/tasks/x?tab=y`.
	 */
	startLogin(returnTo: string): Promise<string | undefined>;

	/** Ends the session. Afterwards `getViewer()` resolves to `GUEST`. */
	logout(): Promise<void>;
}

/**
 * `returnTo` if it is a path on this site, else `fallback`. Guards the sign-in redirect against
 * links like `/login?next=https://evil.example` (open redirect).
 */
export function safeReturnPath(returnTo: string | null | undefined, fallback = '/'): string {
	if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) return fallback;
	if (returnTo.includes('\\')) return fallback;
	return returnTo;
}
