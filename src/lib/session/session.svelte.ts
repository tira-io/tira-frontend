/**
 * Who uses the page, shared by everything on it. The root layout loads the viewer once in the
 * browser and calls `refreshIfStale()` when the tab is shown again; components read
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

/** After this long in a background tab, the viewer is checked again when the tab is shown. */
const STALE_AFTER_MS = 5 * 60_000;

class SessionState {
	/** `undefined` while loading. A failed check counts as guest, so the page can offer sign-in. */
	viewer: Viewer | undefined = $state();

	#service: Promise<SessionService> | undefined;
	#pending: Promise<Viewer> | undefined;
	#loadedAt = 0;

	/** Checks the viewer again if the tab is shown after `STALE_AFTER_MS` in the background. */
	refreshIfStale(): void {
		if (document.visibilityState === 'visible' && Date.now() - this.#loadedAt > STALE_AFTER_MS) {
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
		await (await this.#serviceOnce()).logout();
		this.viewer = GUEST;
		this.#loadedAt = Date.now();
	}

	async #load(): Promise<Viewer> {
		let viewer: Viewer;
		try {
			viewer = await (await this.#serviceOnce()).getViewer();
		} catch (reason) {
			console.error('Could not check who is signed in:', reason);
			viewer = GUEST;
		}
		this.viewer = viewer;
		this.#loadedAt = Date.now();
		return viewer;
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

/** The session of this page. Only use it in the browser (effects, event handlers, markup). */
export const session = new SessionState();
