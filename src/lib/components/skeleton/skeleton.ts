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

/**
 * The widths of a table at the last visit: of the whole table in pixels and of each column as a
 * fraction of it. Its loading state takes them over, so the columns do not jump when the rows arrive.
 */
export type TableLayout = { width: number; columns: number[] };

export function rememberedLayout(key: string): TableLayout | undefined {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(`tira:layout:${key}`) ?? 'null');
		if (typeof stored !== 'object' || stored === null) return undefined;
		const { width, columns } = stored as Partial<TableLayout>;
		const isValid =
			typeof width === 'number' &&
			width > 0 &&
			Array.isArray(columns) &&
			columns.every((fraction) => typeof fraction === 'number' && fraction >= 0 && fraction <= 1);
		return isValid ? { width, columns } : undefined;
	} catch {
		return undefined;
	}
}

export function rememberLayout(key: string, layout: TableLayout): void {
	try {
		localStorage.setItem(`tira:layout:${key}`, JSON.stringify(layout));
	} catch {
		// Storage is unavailable or full; the next loading state sizes its columns by the headers.
	}
}
