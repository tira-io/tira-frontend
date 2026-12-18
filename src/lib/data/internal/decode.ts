/**
 * Checks for files written by hand (the data file of the `file` source, the event files): a wrong
 * value fails with its path instead of being dropped, so the mistake is easy to find.
 */
import { DataSourceError } from '../errors.ts';
import type { JsonObject } from './json.ts';

export function invalid(path: string, message: string): never {
	throw new DataSourceError('invalid-data', `${path}: ${message}`);
}

/** A string `key` that must be one of `allowed`; `fallback` makes it optional. */
export function oneOf<const T extends string>(
	json: JsonObject,
	key: string,
	allowed: readonly T[],
	fallback?: T
): T {
	const value = fallback === undefined ? json.string(key) : (json.optionalString(key) ?? fallback);
	if (!isOneOf(value, allowed)) {
		invalid(`${json.path}.${key}`, `must be one of ${allowed.join(', ')}, got "${value}"`);
	}
	return value;
}

/** An optional string that `normalize` must accept, e.g. a URL. */
export function checked(
	json: JsonObject,
	key: string,
	normalize: (value: string) => string | undefined,
	expected: string
): string | undefined {
	const value = json.optionalString(key);
	if (value === undefined) return undefined;
	const normalized = normalize(value);
	if (normalized === undefined)
		invalid(`${json.path}.${key}`, `must be ${expected}, got "${value}"`);
	return normalized;
}

export function assertUnique(values: readonly string[], path: string): void {
	const duplicate = firstDuplicate(values);
	if (duplicate !== undefined) invalid(path, `"${duplicate}" is listed twice`);
}

export function assertUniqueIds(items: readonly { id: string }[], path: string): void {
	const duplicate = firstDuplicate(items.map(({ id }) => id));
	if (duplicate !== undefined) invalid(path, `the ID "${duplicate}" is used twice`);
}

/** Every ID in `ids` must exist in `known`, e.g. the events a publication names. */
export function assertKnown(
	ids: readonly string[],
	known: ReadonlySet<string>,
	path: string,
	kind: string
): void {
	ids.forEach((id, index) => {
		if (!known.has(id)) invalid(`${path}[${index}]`, `no ${kind} with ID "${id}" in ${kind}s`);
	});
}

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
	return (allowed as readonly string[]).includes(value);
}

function firstDuplicate(values: readonly string[]): string | undefined {
	const seen = new Set<string>();
	for (const value of values) {
		if (seen.has(value)) return value;
		seen.add(value);
	}
	return undefined;
}
