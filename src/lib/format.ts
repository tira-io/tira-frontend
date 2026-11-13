/**
 * A count with spaces between groups of three digits: `1 123`, `48 563`. The space does not break,
 * so a number never wraps across two lines.
 */
export function formatCount(value: number): string {
	return value.toLocaleString('en').replaceAll(',', ' ');
}
