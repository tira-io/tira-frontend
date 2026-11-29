/**
 * Runs `load` at most once and shares the result, so a data source that needs the same list for
 * two answers fetches it once. A failure is not cached, so a later call tries again.
 */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
	return resettableOnce(load);
}

/** A value loaded by `once` that can be dropped, so the next call loads it again. */
export interface ResettableOnce<T> {
	(): Promise<T>;
	/** Forgets the value, e.g. a token the backend no longer accepts. */
	reset(): void;
}

/** `once` with `reset()`. */
export function resettableOnce<T>(load: () => Promise<T>): ResettableOnce<T> {
	let pending: Promise<T> | undefined;
	const get = () =>
		(pending ??= load().catch((error: unknown) => {
			pending = undefined;
			throw error;
		}));
	return Object.assign(get, { reset: () => (pending = undefined) });
}

/** `once` per key, e.g. one request per task that everything needing it shares. */
export function oncePer<K, T>(load: (key: K) => Promise<T>): (key: K) => Promise<T> {
	const loaders = new Map<K, () => Promise<T>>();
	return (key) => {
		let loader = loaders.get(key);
		if (!loader) loaders.set(key, (loader = once(() => load(key))));
		return loader();
	};
}
