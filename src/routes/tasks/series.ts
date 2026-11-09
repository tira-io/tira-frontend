/** A year like `2025` or a range like `2023-2024` / `2023/24`, anywhere in a name. */
const YEAR = /\b(?:19|20)\d{2}(?:\s*[-–/]\s*(?:(?:19|20)\d{2}|\d{2}))?\b/g;

function withoutYears(name: string): string {
	return name.replace(YEAR, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Whether two task names differ only in their year, e.g. "Generative AI Authorship Verification
 * PAN@CLEF 2025" and "… PAN@CLEF 2026": editions of the same task.
 */
export function differOnlyInYear(a: string, b: string): boolean {
	if (a === b) return false;
	const hasYear = (name: string) => name.search(YEAR) !== -1;
	return hasYear(a) && hasYear(b) && withoutYears(a) === withoutYears(b);
}
