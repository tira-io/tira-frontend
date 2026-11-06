/**
 * A width between `min` and `max` that varies with `seed`, so placeholder rows look like real text
 * of different lengths, but are the same on every render (no layout jumps, stable screenshots).
 */
export function varyingWidth(seed: number, min: number, max: number, unit = '%'): string {
	// Knuth's multiplicative hash spreads consecutive seeds over the range.
	const fraction = ((Math.imul(seed + 1, 2654435761) >>> 0) % 1000) / 1000;
	return `${Math.round(min + fraction * (max - min))}${unit}`;
}

/**
 * How many items a list had at the last visit, so its loading state can show as many placeholders
 * and the page does not jump when the items arrive. Stored per browser, best effort: without
 * storage (private mode, server rendering) it returns `fallback`.
 */
export function rememberedCount(key: string, fallback: number, max = 50): number {
	try {
		const stored = localStorage.getItem(`tira:count:${key}`);
		const count = Number(stored);
		return stored !== null && Number.isInteger(count) && count >= 0
			? Math.min(count, max)
			: fallback;
	} catch {
		return fallback;
	}
}

export function rememberCount(key: string, count: number): void {
	try {
		localStorage.setItem(`tira:count:${key}`, String(count));
	} catch {
		// Storage is unavailable or full; the next loading state uses the fallback.
	}
}
