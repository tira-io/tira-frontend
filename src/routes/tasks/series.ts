const YEAR = /\b(?:19|20)\d{2}(?:\s*[-–/]\s*(?:(?:19|20)\d{2}|\d{2}))?\b/g;

function withoutYears(name: string): string {
	return name.replace(YEAR, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

const hasYear = (name: string) => name.search(YEAR) !== -1;

/**
 * Whether `name` is an edition of the same task series as `previous`: both have a year and are
 * the same apart from their years. The same name twice counts too (two tasks of one edition).
 */
export function isEditionOf(name: string, previous: string): boolean {
	return hasYear(name) && hasYear(previous) && withoutYears(name) === withoutYears(previous);
}

/**
 * The part of `name` that repeats the row above when `name` is a further edition of `previous`:
 * the name up to its year, e.g. `Touché ` of `Touché 2021`. `undefined` for a new task.
 */
export function repeatedPart(name: string, previous: string | undefined): string | undefined {
	if (previous === undefined || !isEditionOf(name, previous)) return undefined;
	return name.slice(0, name.search(YEAR)) || undefined;
}
