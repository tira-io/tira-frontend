/**
 * The token of the TIRA client (`tira-cli login --token …`, GitHub secret `TIRA_CLIENT_TOKEN`) for
 * the team the wizard submits as. The team is chosen before the wizard opens (`SubmitButton`).
 *
 * The backend creates the token the first time it is asked for it, so it is only loaded when the
 * user reveals or copies it, never when the wizard opens, and never retried without a click. It
 * lives in the wizard's state only: not in storage, URLs or logs.
 */
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { DataSourceError } from '#lib/data/errors.ts';
import type { SubmissionService, Submitter } from '#lib/data/index.ts';

export type CliTokenStatus =
	| { readonly kind: 'idle' }
	| { readonly kind: 'loading' }
	| { readonly kind: 'ready'; readonly token: string }
	/** The session ended while the wizard was open. */
	| { readonly kind: 'signed-out' }
	/**
	 * `message`: the backend refused to create the token, with its reason, so trying again will not
	 * help. Without it, the request failed (e.g. the network) and may succeed later.
	 */
	| { readonly kind: 'failed'; readonly message?: string };

/** Loads the token. Rejects with a `DataSourceError` if the backend refuses or fails. */
export type CliTokenLoader = () => Promise<string>;

/** The loader for the submitter's team. Pass `getSubmissionService` from `#lib/data`. */
export function createCliTokenLoader(
	submitter: Submitter,
	submissions: () => Promise<SubmissionService>
): CliTokenLoader {
	return async () => (await submissions()).getCliToken(submitter);
}

/** The token's loading state, shared by every place of the wizard that shows it. */
export class CliTokenState {
	status: CliTokenStatus = $state({ kind: 'idle' });

	readonly #load: CliTokenLoader;
	readonly #onsignedout: (() => void) | undefined;
	#pending: Promise<string | undefined> | undefined;

	/** @param onsignedout Called if the session has ended, e.g. to update the header. */
	constructor(load: CliTokenLoader, onsignedout?: () => void) {
		this.#load = load;
		this.#onsignedout = onsignedout;
	}

	/** The token, once loaded. */
	get token(): string | undefined {
		return this.status.kind === 'ready' ? this.status.token : undefined;
	}

	/**
	 * The token, loading it first if needed. Call it from the click that needs the token. Resolves
	 * to `undefined` if there is none; `status` then says why.
	 */
	request(): Promise<string | undefined> {
		if (this.status.kind === 'ready') return Promise.resolve(this.status.token);
		this.#pending ??= this.#run().finally(() => (this.#pending = undefined));
		return this.#pending;
	}

	async #run(): Promise<string | undefined> {
		this.status = { kind: 'loading' };
		try {
			this.status = { kind: 'ready', token: await this.#load() };
		} catch (reason) {
			if (reason instanceof DataSourceError && reason.kind === 'unauthorized') {
				this.status = { kind: 'signed-out' };
				this.#onsignedout?.();
			} else {
				// The error names the request, never the token.
				console.error('The TIRA token could not be loaded:', reason);
				// An answer below 500 (legacy: a failure reported with HTTP 200) is a refusal; a 5xx
				// or no answer at all may pass.
				const refused =
					reason instanceof DataSourceError && reason.status !== undefined && reason.status < 500;
				this.status = { kind: 'failed', message: refused ? reason.message : undefined };
			}
		}
		return this.token;
	}
}
