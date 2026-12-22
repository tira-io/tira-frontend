/**
 * The page a user signs in from, kept in the tab's session storage while they are on the backend's
 * sign-in: Discourse always returns to the same address, `/login?returned`, which then goes on to
 * this page.
 */
import { safeReturnPath } from '#lib/data/session-service.ts';

const KEY = 'tira-sign-in-return';

type ReturnStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Does nothing where storage is blocked: the user then returns to the start page. */
export function rememberReturnPage(path: string, storage: () => ReturnStorage = tabStorage): void {
	try {
		storage().setItem(KEY, path);
	} catch {
		// Storage blocked.
	}
}

/** The remembered page, a checked path of this site; `undefined` if there is none. */
export function rememberedReturnPage(
	storage: () => ReturnStorage = tabStorage
): string | undefined {
	try {
		const path = storage().getItem(KEY);
		return path ? safeReturnPath(path) : undefined;
	} catch {
		return undefined;
	}
}

export function forgetReturnPage(storage: () => ReturnStorage = tabStorage): void {
	try {
		storage().removeItem(KEY);
	} catch {
		// Storage blocked.
	}
}

const tabStorage = () => sessionStorage;
