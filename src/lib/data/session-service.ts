/**
 * Who uses the frontend, and signing in and out.
 *
 * The backend decides who is signed in and what they may do. The frontend uses the viewer only to shape the page: show "Sign in" or the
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
	/**
	 * The names of all groups of the user, e.g. `tira_vm_team-a`: the values an API key can be
	 * limited to. Absent if the source does not tell.
	 */
	readonly groups?: readonly string[];
}

export type Viewer = Guest | SignedInUser;

export const GUEST: Guest = Object.freeze({ kind: 'guest' });

/** Where users have the account they sign in with, e.g. the forum. */
export interface LoginProvider {
	/** For `startLogin()`, e.g. `discourse`. */
	readonly id: string;
	/** What to call it, e.g. `Discourse`. */
	readonly name: string;
}

/**
 * Selected like the data source with `getSessionService()`: the v1 API signs users in for every API
 * source, the demo needs none. Rejects with a `DataSourceError` on failure.
 */
export interface SessionService {
	/** Who is signed in. Resolves to `GUEST` if nobody is; rejects only if the backend fails. */
	getViewer(): Promise<Viewer>;

	/** The ways to sign in: usually one, and none if the backend has no sign-in. */
	loginProviders(): Promise<readonly LoginProvider[]>;

	/**
	 * Starts signing in. Resolves to the URL to navigate to, or `undefined` if the service signed in
	 * without leaving the page. The backend returns to `/login?code=…&state=…`.
	 *
	 * @param state A random value that comes back unchanged. The sign-in page only accepts a sign-in
	 *   it has started itself, so nobody can be signed in to the account of somebody else by a link.
	 */
	startLogin(providerId: string, state: string): Promise<string | undefined>;

	/**
	 * Completes signing in with the `code` the backend returned, which works once and only for a
	 * minute. Rejects with the kind `unauthorized` if it does not work any more.
	 */
	completeLogin(code: string): Promise<void>;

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
