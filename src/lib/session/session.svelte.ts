/**
 * Who uses the page, shared by everything on it. The root layout loads the viewer once in the
 * browser and calls `recheck()` when the user comes back to the tab; components read
 * `session.viewer` and link to `session.loginHref()`.
 *
 * ```svelte
 * {#if session.viewer?.kind === 'user'}Hi {session.viewer.username}{/if}
 * <a href={session.loginHref(returnPathOf(page.url))}>Sign in</a>
 * ```
 *
 * The viewer is never loaded in a `load` function: prerendered pages must not contain anybody's
 * data, and public pages should not wait for it. Until it is known, `viewer` is `undefined`.
 * The roles only shape the page; the backend checks every request itself.
 *
 * The session is shared with the other TIRA applications on the API's host (the old frontend, the
 * forum), so it can end or begin there at any time. That is why it is checked on every return.
 */
import { browser } from '$app/env';
import { resolve } from '$app/paths';
import { getSessionService, GUEST } from '#lib/data/index.ts';
import type { SessionService, Viewer } from '#lib/data/index.ts';

/**
 * The page to return to after signing in: path and query of `url`. Prerendered pages have no
 * query at build time, so it is left out there; links are rendered again in the browser.
 */
export function returnPathOf(url: Pick<URL, 'pathname' | 'search'>): string {
	return browser ? url.pathname + url.search : url.pathname;
}

/** Returning to a tab can fire two events (shown, focused), which need only one check. */
const RECHECK_AFTER_MS = 2000;

/** Exported for its tests; everything else uses `session`. */
export class SessionState {
	/**
	 * `undefined` while loading. The same object as long as nothing about the viewer changes, so a
	 * check does not reload what depends on it (and lose what the user has entered).
	 */
	viewer: Viewer | undefined = $state.raw();

	#service: Promise<SessionService> | undefined;
	#pending: Promise<Viewer> | undefined;
	#loadedAt = 0;
	/** Counts sign-outs, to drop the answer of a check that began before one. */
	#logouts = 0;

	/** The user is back on the page: checks whether they signed in or out elsewhere meanwhile. */
	recheck(): void {
		if (document.visibilityState === 'visible' && Date.now() - this.#loadedAt > RECHECK_AFTER_MS) {
			void this.refresh();
		}
	}

	/** Asks the backend who is signed in, e.g. after a request was refused with 401. */
	refresh(): Promise<Viewer> {
		this.#pending ??= this.#load().finally(() => (this.#pending = undefined));
		return this.#pending;
	}

	/**
	 * Path of this frontend's sign-in page, which hands over to the backend and then returns to
	 * `returnTo`. A plain link, so it works before the viewer is loaded and opens in a new tab.
	 */
	loginHref(returnTo: string): string {
		return `${resolve('/login')}?next=${encodeURIComponent(returnTo)}`;
	}

	/** Where to send the browser to sign in; `undefined` if signing in needed no navigation. */
	async startLogin(returnTo: string): Promise<string | undefined> {
		return (await this.#serviceOnce()).startLogin(returnTo);
	}

	/** Ends the session. Rejects with a `DataSourceError` if the backend refuses. */
	async logout(): Promise<void> {
		try {
			await (await this.#serviceOnce()).logout();
		} catch (reason) {
			// Signed out elsewhere already: that is what the user wants.
			if ((await this.refresh()).kind === 'user') throw reason;
		}
		this.#logouts++;
		this.viewer = GUEST;
		this.#loadedAt = Date.now();
	}

	async #load(): Promise<Viewer> {
		const logouts = this.#logouts;
		let viewer: Viewer;
		try {
			viewer = await (await this.#serviceOnce()).getViewer();
		} catch (reason) {
			console.error('Could not check who is signed in:', reason);
			// Offline for a moment is not signed out. Before the first answer, the page offers sign-in.
			viewer = this.viewer ?? GUEST;
		}
		if (logouts !== this.#logouts) return this.viewer ?? GUEST;
		if (!sameViewer(this.viewer, viewer)) this.viewer = viewer;
		this.#loadedAt = Date.now();
		return this.viewer ?? viewer;
	}

	/** The service, created on first use; a failure is not kept, so the next call tries again. */
	#serviceOnce(): Promise<SessionService> {
		this.#service ??= getSessionService().catch((reason: unknown) => {
			this.#service = undefined;
			throw reason;
		});
		return this.#service;
	}
}

/** Viewers are plain data that an adapter always builds the same way. */
function sameViewer(a: Viewer | undefined, b: Viewer): boolean {
	return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** The session of this page. Only use it in the browser (effects, event handlers, markup). */
export const session = new SessionState();
