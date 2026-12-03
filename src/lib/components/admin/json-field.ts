/** JSON settings edited as text: how a value is shown, and whether a text is valid JSON. */

/** The text a form shows for a JSON value; empty for none. */
export function toJsonText(value: unknown): string {
	if (value === undefined || value === null) return '';
	return JSON.stringify(value, null, 2);
}

export type ParsedJson = { ok: true; value: unknown } | { ok: false; error: string };

/** Parses the text of a JSON field; an empty text is `undefined` (not set). */
export function parseJsonText(text: string): ParsedJson {
	if (!text.trim()) return { ok: true, value: undefined };
	try {
		return { ok: true, value: JSON.parse(text) };
	} catch (error) {
		const detail = error instanceof SyntaxError ? error.message : String(error);
		return { ok: false, error: `This is not valid JSON: ${detail}` };
	}
}

/** Whether a text is an absolute http(s) URL. */
export function isHttpUrl(text: string): boolean {
	if (!URL.canParse(text.trim())) return false;
	const { protocol } = new URL(text.trim());
	return protocol === 'http:' || protocol === 'https:';
}
