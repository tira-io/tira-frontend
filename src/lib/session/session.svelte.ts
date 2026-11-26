/**
 * Who uses the page, shared by everything on it. The root layout calls `session.start()` once in
 * the browser; components read `session.viewer` and link to `session.loginHref()`.
 *
 * ```svelte
 * {#if session.viewer?.kind === 'user'}Hi {session.viewer.username}{/if}
 * {#if session.isTeamMember(teamId)}<SubmitButton />{/if}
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
export const STALE_AFTER_MS = 5 * 60_000;

export class SessionState {
	/** `undefined` while loading. A failed check counts as guest, so the page can offer sign-in. */
	viewer: Viewer | undefined = $state();

	readonly #getService: () => Promise<SessionService>;
	#service: Promise<SessionService> | undefined;
	#pending: Promise<Viewer> | undefined;
	#loadedAt = 0;

	constructor(getService: () => Promise<SessionService> = () => getSessionService()) {
		this.#getService = getService;
	}

	get signedIn(): boolean {
		return this.viewer?.kind === 'user';
	}

	get isAdmin(): boolean {
		return this.viewer?.kind === 'user' && this.viewer.admin;
	}

	isTeamMember(teamId: string): boolean {
		return (
			this.viewer?.kind === 'user' && (this.viewer.admin || this.viewer.teams.includes(teamId))
		);
	}

	organizes(organizerId: string): boolean {
		return (
			this.viewer?.kind === 'user' &&
			(this.viewer.admin || this.viewer.organizerOf.includes(organizerId))
		);
	}

	/**
	 * Loads the viewer and checks it again when a tab comes back after a while. Returns a function
	 * that stops the checks. Call it once, from the root layout's `onMount`.
	 */
	start(): () => void {
		void this.refresh();
		const onVisible = () => {
			if (document.visibilityState === 'visible' && Date.now() - this.#loadedAt > STALE_AFTER_MS) {
				void this.refresh();
			}
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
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

	#serviceOnce(): Promise<SessionService> {
		this.#service ??= this.#getService().catch((reason: unknown) => {
			this.#service = undefined;
			throw reason;
		});
		return this.#service;
	}
}

/** The session of this page. Only use it in the browser (effects, event handlers, markup). */
export const session = new SessionState();
