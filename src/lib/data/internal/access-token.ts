/**
 * The access token of the v1 API, which the frontend gets when the user signs in: whoever has one is
 * signed in, everybody else is a guest. This is the only place that stores it.
 *
 * It is kept in `localStorage`, so that a sign-in lasts and counts in every tab. The API offers no
 * HttpOnly cookie, so a script injected into the page could read the token; the Content Security
 * Policy (`src/csp.ts`) is what keeps such scripts out. Never log the token or put it into a URL.
 */

const KEY = 'tira-access-token';

export interface AccessTokenStore {
	/** The token; `undefined` if there is none or it has expired. */
	current(): string | undefined;
	save(value: string, lifetimeSeconds: number): void;
	/**
	 * Forgets the token. With `value`, only if that is still the current one: the late answer to a
	 * request with an old token must not end a new sign-in.
	 */
	discard(value?: string): void;
	/**
	 * Calls `listener` whenever the token was saved or forgotten, also by another tab. Returns a
	 * function that ends this.
	 */
	onChange(listener: () => void): () => void;
}

interface StoredToken {
	readonly value: string;
	/** Milliseconds since the epoch. */
	readonly expiresAt: number;
}

type TokenStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function createAccessTokenStore(
	storage: () => TokenStorage = () => localStorage
): AccessTokenStore {
	/** Only used where storage is blocked or full: the sign-in then ends with the page. */
	let memory: StoredToken | undefined;
	const listeners = new Set<() => void>();

	function read(): StoredToken | undefined {
		try {
			return decode(storage().getItem(KEY)) ?? memory;
		} catch {
			return memory;
		}
	}

	function write(token: StoredToken | undefined): void {
		memory = undefined;
		try {
			if (token) storage().setItem(KEY, JSON.stringify(token));
			else storage().removeItem(KEY);
		} catch {
			memory = token;
		}
		for (const listener of listeners) listener();
	}

	return {
		current() {
			const token = read();
			return token && token.expiresAt > Date.now() ? token.value : undefined;
		},

		save(value, lifetimeSeconds) {
			write({ value, expiresAt: Date.now() + lifetimeSeconds * 1000 });
		},

		discard(value) {
			const token = read();
			if (token && (value === undefined || value === token.value)) write(undefined);
		},

		onChange(listener) {
			// Browsers send this event to the other tabs only. The key is `null` if all was cleared.
			const onStorage = ({ key }: StorageEvent) => {
				if (key === KEY || key === null) listener();
			};
			listeners.add(listener);
			globalThis.addEventListener?.('storage', onStorage);
			return () => {
				listeners.delete(listener);
				globalThis.removeEventListener?.('storage', onStorage);
			};
		}
	};
}

function decode(json: string | null): StoredToken | undefined {
	if (!json) return undefined;
	try {
		const { value, expiresAt } = JSON.parse(json) as Partial<StoredToken>;
		return typeof value === 'string' && value && typeof expiresAt === 'number'
			? { value, expiresAt }
			: undefined;
	} catch {
		return undefined;
	}
}

/** The token of this browser. */
export const accessToken = createAccessTokenStore();
