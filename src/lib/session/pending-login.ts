/**
 * A sign-in that has left for the backend, kept in the tab's session storage until the backend
 * returns to `/login?code=…&state=…`:
 *
 * - `state` proves that this tab started the sign-in. Without it, a link with the code of somebody
 *   else would sign the user in to that account.
 * - `returnTo` is the page the user came from.
 */
import { safeReturnPath } from '#lib/data/session-service.ts';

const KEY = 'tira-pending-login';

export interface PendingLogin {
	readonly state: string;
	/** Path on this site, with query, e.g. `/tasks/x?tab=y`. */
	readonly returnTo: string;
}

type LoginStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Throws where storage is blocked: the sign-in could not be completed after returning. */
export function rememberLogin(login: PendingLogin, storage: () => LoginStorage = tabStorage): void {
	storage().setItem(KEY, JSON.stringify(login));
}

/**
 * The page to return to if this tab started the sign-in with this `state`, a checked path of this
 * site; else `undefined`. Works once per sign-in.
 */
export function takeReturnPage(
	state: string | null,
	storage: () => LoginStorage = tabStorage
): string | undefined {
	try {
		const login = JSON.parse(storage().getItem(KEY) ?? 'null') as PendingLogin | null;
		storage().removeItem(KEY);
		return login && login.state === state ? safeReturnPath(login.returnTo) : undefined;
	} catch {
		return undefined;
	}
}

const tabStorage = () => sessionStorage;
