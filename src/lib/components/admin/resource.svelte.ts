/**
 * Data of the Admin area that a page shows and reloads: loading, there, or failed with a reason.
 * An answer for an earlier load is dropped, so a slow first request cannot overwrite a newer one.
 */
import { describeFailure } from './failure.ts';

export type ResourceStatus<T> =
	| { readonly kind: 'idle' }
	| { readonly kind: 'loading'; readonly previous?: T }
	| { readonly kind: 'ready'; readonly value: T }
	| { readonly kind: 'failed'; readonly message: string };

export class Resource<T> {
	status: ResourceStatus<T> = $state.raw({ kind: 'idle' });

	/** The data, also while it reloads; `undefined` before the first load succeeds. */
	value: T | undefined = $derived(
		this.status.kind === 'ready'
			? this.status.value
			: this.status.kind === 'loading'
				? this.status.previous
				: undefined
	);

	readonly #load: () => Promise<T>;
	readonly #onfailure: (reason: unknown) => void;
	#latestRequest = 0;

	/**
	 * @param load Loads the data; may reject with a `DataSourceError`.
	 * @param onfailure Called with each failure, e.g. to check the session after a 401.
	 */
	constructor(load: () => Promise<T>, onfailure: (reason: unknown) => void = () => {}) {
		this.#load = load;
		this.#onfailure = onfailure;
	}

	/** Loads the data, keeping the current data visible meanwhile. */
	async load(): Promise<void> {
		const request = ++this.#latestRequest;
		this.status = { kind: 'loading', previous: this.value };
		try {
			const value = await this.#load();
			if (request === this.#latestRequest) this.status = { kind: 'ready', value };
		} catch (reason) {
			if (request !== this.#latestRequest) return;
			this.status = { kind: 'failed', message: describeFailure(reason) };
			this.#onfailure(reason);
		}
	}

	/** Loads the data unless it was loaded or is loading. */
	ensure(): Promise<void> {
		return this.status.kind === 'idle' ? this.load() : Promise.resolve();
	}

	/** Changes the data in place after a change the page made itself, without a request. */
	update(change: (value: T) => T): void {
		if (this.status.kind === 'ready') {
			this.status = { kind: 'ready', value: change(this.status.value) };
		}
	}
}
