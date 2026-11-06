/** `V1ProblemJSON`: RFC 9457 problem details, the error body of the v1 API. */

/** The message to show for a problem+json body: `detail`, the `errors` details, or `title`. */
export function problemMessage(body: unknown): string | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const { title, detail, errors } = body as Record<string, unknown>;

	const details = Array.isArray(errors)
		? errors
				.map((error: unknown) =>
					typeof error === 'object' && error !== null
						? (error as Record<string, unknown>).detail
						: undefined
				)
				.filter((text): text is string => typeof text === 'string' && text.trim() !== '')
		: [];

	if (typeof detail === 'string' && detail.trim()) return [detail, ...details].join('; ');
	if (details.length > 0) return details.join('; ');
	if (typeof title === 'string' && title.trim()) return title;
	// DRF answers with `{ detail }` until the problem format is implemented; covered above.
	return undefined;
}
