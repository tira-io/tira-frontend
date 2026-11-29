import { abbreviateMiddle } from '../../abbreviate.ts';
import { DataSourceError, type DataSourceErrorKind } from '../errors.ts';

/**
 * Reads untrusted JSON (API responses, data files) with type checks. A mismatch throws a
 * `DataSourceError` naming the path, e.g. `GET /api/task-list: context.task_list[3].task_id`.
 *
 * Missing values: `undefined` and `null` both count as absent, because the APIs use them
 * interchangeably.
 */
export class JsonObject {
	readonly path: string;
	private readonly value: Readonly<Record<string, unknown>>;
	private readonly errorKind: DataSourceErrorKind;

	private constructor(
		value: Readonly<Record<string, unknown>>,
		path: string,
		errorKind: DataSourceErrorKind
	) {
		this.value = value;
		this.path = path;
		this.errorKind = errorKind;
	}

	static from(
		value: unknown,
		path: string,
		errorKind: DataSourceErrorKind = 'invalid-response'
	): JsonObject {
		if (!isRecord(value)) fail(errorKind, path, 'an object', value);
		return new JsonObject(value, path, errorKind);
	}

	has(key: string): boolean {
		return this.value[key] !== undefined && this.value[key] !== null;
	}

	string(key: string): string {
		return this.required(key, this.optionalString(key), 'a string');
	}

	optionalString(key: string): string | undefined {
		return this.optional(key, 'a string', (value) => typeof value === 'string');
	}

	/** A string that is not empty after trimming. */
	nonEmptyString(key: string): string {
		const value = this.string(key);
		if (!value.trim()) fail(this.errorKind, this.at(key), 'a non-empty string', value);
		return value;
	}

	optionalNonEmptyString(key: string): string | undefined {
		const value = this.optionalString(key);
		return value?.trim() ? value : undefined;
	}

	/** An array of non-empty strings, e.g. IDs. Absent counts as empty. */
	nonEmptyStrings(key: string): string[] {
		if (!this.has(key)) return [];
		return this.array(key, (value, path) => {
			if (typeof value !== 'string' || !value.trim()) {
				fail(this.errorKind, path, 'a non-empty string', value);
			}
			return value;
		});
	}

	/** A non-negative integer, e.g. a count. */
	optionalCount(key: string): number | undefined {
		return this.optional(
			key,
			'a non-negative integer',
			(value): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
		);
	}

	count(key: string): number {
		return this.required(key, this.optionalCount(key), 'a non-negative integer');
	}

	boolean(key: string): boolean {
		return this.required(key, this.optionalBoolean(key), 'a boolean');
	}

	optionalBoolean(key: string): boolean | undefined {
		return this.optional(key, 'a boolean', (value) => typeof value === 'boolean');
	}

	object(key: string): JsonObject {
		return this.required(key, this.optionalObject(key), 'an object');
	}

	optionalObject(key: string): JsonObject | undefined {
		if (!this.has(key)) return undefined;
		return JsonObject.from(this.value[key], this.at(key), this.errorKind);
	}

	/** An array whose items are read with `item`. */
	array<T>(key: string, item: (value: unknown, path: string) => T): T[] {
		return readArray(this.value[key], this.at(key), item, this.errorKind);
	}

	/** The raw value, for fields whose type varies (e.g. `0` or `"0"`). */
	raw(key: string): unknown {
		return this.value[key];
	}

	private at(key: string): string {
		return `${this.path}.${key}`;
	}

	private optional<T>(
		key: string,
		expected: string,
		check: (value: unknown) => value is T
	): T | undefined {
		if (!this.has(key)) return undefined;
		const value = this.value[key];
		if (!check(value)) fail(this.errorKind, this.at(key), expected, value);
		return value;
	}

	private required<T>(key: string, value: T | undefined, expected: string): T {
		if (value === undefined) fail(this.errorKind, this.at(key), expected, this.value[key]);
		return value;
	}
}

export function readArray<T>(
	value: unknown,
	path: string,
	item: (value: unknown, path: string) => T,
	errorKind: DataSourceErrorKind = 'invalid-response'
): T[] {
	if (!Array.isArray(value)) fail(errorKind, path, 'an array', value);
	return value.map((entry, index) => item(entry, `${path}[${index}]`));
}

/** An object that is not an array, e.g. a JSON object. */
export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describe(value: unknown): string {
	if (value === undefined) return 'nothing';
	if (value === null) return 'null';
	if (Array.isArray(value)) return 'an array';
	if (typeof value === 'string') {
		return `the string ${JSON.stringify(abbreviateMiddle(value, 40))}`;
	}
	return typeof value === 'object' ? 'an object' : `${typeof value} ${String(value)}`;
}

function fail(kind: DataSourceErrorKind, path: string, expected: string, actual: unknown): never {
	throw new DataSourceError(kind, `${path}: expected ${expected}, got ${describe(actual)}`);
}
