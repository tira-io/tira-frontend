/**
 * `LegacyEnvelope`: `{ status, message?, context }` around most legacy responses.
 *
 * `status` is typed inconsistently (`0`, `"0"`, `1`, `"1"`) and not used consistently (errors are
 * mostly HTTP 200 with status 1, but not always). So the adapter does not trust it: a response is
 * valid if `context` holds the expected key, and `status`/`message` only explain a failure.
 */
import { JsonObject } from '../../internal/json.ts';

export interface LegacyEnvelope {
	readonly failed: boolean;
	readonly message?: string;
	readonly context?: JsonObject;
}

export function decodeEnvelope(body: unknown, label: string): LegacyEnvelope {
	const json = JsonObject.from(body, label);
	const status = json.raw('status');
	const message = json.raw('message');
	return {
		failed: status === 1 || status === '1',
		message: typeof message === 'string' && message.trim() ? message : undefined,
		context: json.optionalObject('context')
	};
}

/** Extracts the error message of a legacy or DRF (`{ detail }`) error body. */
export function legacyErrorMessage(body: unknown): string | undefined {
	if (typeof body !== 'object' || body === null) return undefined;
	const { message, detail } = body as Record<string, unknown>;
	if (typeof detail === 'string' && detail.trim()) return detail;
	if (typeof message === 'string' && message.trim()) return message;
	return undefined;
}
