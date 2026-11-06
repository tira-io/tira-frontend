/** Normalisation shared by the adapters, so every source produces the same values. */

/** Returns the URL if it is an absolute http(s) URL. Anything else (e.g. `javascript:`) is dropped. */
export function httpUrlOrUndefined(value: string | undefined): string | undefined {
	if (!value || !URL.canParse(value.trim())) return undefined;
	const url = new URL(value.trim());
	return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
}

const YEAR = /^\d{4}(?:-\d{4})?$/;

/** Returns `2024` or `2023-2024` style years, anything else is dropped. */
export function yearOrUndefined(value: string | number | undefined): string | undefined {
	const text = value === undefined ? undefined : String(value).trim();
	return text && YEAR.test(text) ? text : undefined;
}
