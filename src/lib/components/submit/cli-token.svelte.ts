/**
 * The token of the TIRA client (`tira-cli login --token …`, GitHub secret `TIRA_CLIENT_TOKEN`) for
 * the team the wizard submits as. The team is chosen before the wizard opens (`SubmitButton`).
 *
 * Every load creates a new API key that is named after the team and the time and belongs to this
 * team only, so it is only loaded when the user reveals or copies it, never when the wizard opens,
 * and never retried without a click. It lives in the wizard's state only: not in storage, URLs or
 * logs.
 */
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import { API_KEY_SCOPES, type ApiKeyService } from '#lib/data/api-key-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import type { Submitter } from '#lib/data/submission-service.ts';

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

/** The loader for the submitter's team. Pass `getApiKeyService` from `#lib/data`. */
export function createCliTokenLoader(
	submitter: Submitter,
	apiKeys: () => Promise<ApiKeyService | undefined>,
	now: () => number = Date.now
): CliTokenLoader {
	return async () => {
		const service = await apiKeys();
		if (!service) throw new DataSourceError('unauthorized', 'There is no signed-in user.');
		const created = now();
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a plain timestamp, nothing reactive
		const iso = (ms: number) => new Date(ms).toISOString();
		// The scopes the client needs for everything it does for the team (the legacy API requires all of
		// them); the group is what limits the key to this team.
		const { key } = await service.create({
			name: `${submitter.teamId} ${iso(created).slice(0, 16).replace('T', ' ')} UTC`,
			scopes: API_KEY_SCOPES.map(({ id }) => id),
			groups: [`tira_vm_${submitter.teamId}`],
			expiresAt: iso(created + 365 * 24 * 3600 * 1000)
		});
		return key;
	};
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
