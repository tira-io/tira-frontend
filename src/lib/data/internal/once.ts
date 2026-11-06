/**
 * Runs `load` at most once and shares the result, so a data source that needs the same list for
 * two answers fetches it once. A failure is not cached, so a later call tries again.
 */
export function once<T>(load: () => Promise<T>): () => Promise<T> {
	let pending: Promise<T> | undefined;
	return () =>
		(pending ??= load().catch((error: unknown) => {
			pending = undefined;
			throw error;
		}));
}
