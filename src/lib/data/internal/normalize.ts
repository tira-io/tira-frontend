/** Normalisation shared by the adapters, so every source produces the same values. */

/** Returns the URL if it is an absolute http(s) URL. Anything else (e.g. `javascript:`) is dropped. */
export function httpUrlOrUndefined(value: string | undefined): string | undefined {
	if (!value || !URL.canParse(value.trim())) return undefined;
	const url = new URL(value.trim());
	return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Returns a calendar day like `2026-09-21` if it exists, anything else is dropped. */
export function isoDayOrUndefined(value: string | undefined): string | undefined {
	const text = value?.trim();
	if (!text || !ISO_DAY.test(text)) return undefined;
	const date = new Date(text);
	// `2026-02-30` either is no date or rolls over to March.
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : undefined;
}

const YEAR = /^\d{4}(?:-\d{4})?$/;

/** Returns `2024` or `2023-2024` style years, anything else is dropped. */
export function yearOrUndefined(value: string | number | undefined): string | undefined {
	const text = value === undefined ? undefined : String(value).trim();
	return text && YEAR.test(text) ? text : undefined;
}
