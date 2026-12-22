import { DataSourceError } from '../../errors.ts';
import type { JsonObject } from '../../internal/json.ts';

/** An ID as text; the backend sends the keys of its database as numbers, others as strings. */
export function idOf(json: JsonObject, key: string): string {
	const value = json.raw(key);
	if (typeof value === 'number' && Number.isInteger(value)) return String(value);
	if (typeof value === 'string' && value.trim()) return value;
	throw new DataSourceError(
		'invalid-response',
		`${json.path}.${key}: expected an ID, got ${JSON.stringify(value) ?? 'nothing'}`
	);
}
