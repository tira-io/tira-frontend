/**
 * The public systems (`components.schemas.System` and `SystemDetails`): E72 `/v1/systems/all` and
 * E73 `/v1/systems/{team}/{system}`. Despite these paths, both are plain Django views of the current
 * API; the REST API v1 has no replacement for them yet.
 *
 * Quirks of the implementation (www.tira.io, November 2026), handled here:
 * - `type` is `Docker`, `VM` or `Upload`.
 * - A system without task lists the task `"None"`.
 * - Only Docker systems have details. Others answer 404 (VM) or the placeholder `{"foo": "1212"}`
 *   with HTTP 200 (upload).
 * - 404 is a JSON text served as `text/html`, or an HTML page if the path does not match.
 */
import { DataSourceError } from '../../errors.ts';
import { assertOk, expandPath, type JsonResponse } from '../../internal/http.ts';
import { JsonObject, readArray } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import type { System, SystemDetails, SystemKind } from '../../model.ts';

const KINDS: Readonly<Record<string, SystemKind>> = {
	docker: 'docker',
	vm: 'vm',
	upload: 'upload'
};

/** How the backend writes a missing task: Python's `None` turned into a string. */
const MISSING_TASK: ReadonlySet<string> = new Set(['None', 'null']);

export function toSystem(value: unknown, path: string): System {
	const json = JsonObject.from(value, path);
	const type = json.string('type');
	const kind = KINDS[type.trim().toLowerCase()];
	if (!kind) {
		throw new DataSourceError('invalid-response', `${path}.type: unknown system type "${type}"`);
	}
	const taskIds = json.has('tasks')
		? json.array('tasks', (task) => (typeof task === 'string' ? task.trim() : ''))
		: [];
	return {
		team: json.nonEmptyString('team'),
		name: json.nonEmptyString('name'),
		kind,
		// Distinct and without empty or missing entries; the order of the source is kept.
		taskIds: [...new Set(taskIds.filter((id) => id && !MISSING_TASK.has(id)))]
	};
}

/** Decodes the list, leaving out invalid systems. */
export function toSystemList(body: unknown, label: string): System[] {
	return skipInvalid(
		readArray(body, label, (item) => item),
		toSystem,
		label
	);
}

/** `undefined` for a deleted system and for the placeholder sent instead of upload details. */
export function toSystemDetails(value: unknown, path: string): SystemDetails | undefined {
	const json = JsonObject.from(value, path);
	if (!json.has('display_name') || json.optionalBoolean('deleted')) return undefined;
	return {
		team: json.nonEmptyString('team'),
		name: json.nonEmptyString('display_name'),
		taskId: json.nonEmptyString('task'),
		description: json.optionalNonEmptyString('description')?.trim(),
		image: json.optionalNonEmptyString('public_image_name')?.trim(),
		command: json.optionalNonEmptyString('command')?.trim(),
		paperUrl: httpUrlOrUndefined(json.optionalString('paper_link')),
		reRanker: json.optionalBoolean('ir_re_ranker') ?? false
	};
}

type Get = (path: string) => Promise<JsonResponse>;
type ErrorMessage = (body: unknown) => string | undefined;

/** E72 */
export async function listPublicSystems(
	get: Get,
	endpoint: string,
	errorMessage: ErrorMessage
): Promise<System[]> {
	const response = await get(endpoint);
	assertOk(response, errorMessage);
	return toSystemList(response.body, response.label);
}

/** E73 */
export async function getPublicSystem(
	get: Get,
	endpoint: string,
	params: { team: string; system: string },
	errorMessage: ErrorMessage
): Promise<SystemDetails | undefined> {
	const response = await get(expandPath(endpoint, params));
	if (response.status === 404) return undefined;
	assertOk(response, errorMessage);
	return toSystemDetails(response.body, response.label);
}
