/**
 * The data file format: the domain model as JSON, so a file can be written by hand without knowing
 * any API. See the "Data sources" section of the README for an example.
 *
 * Validation is strict, because a file is written by people: a wrong value fails with its path
 * instead of being dropped, IDs must be unique and every dataset's task must exist.
 */
import { DataSourceError } from '../../errors.ts';
import {
	DATASET_VISIBILITIES,
	TASK_TYPES,
	type Dataset,
	type PlatformStatistics,
	type Task
} from '../../model.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined, yearOrUndefined } from '../../internal/normalize.ts';

export const SNAPSHOT_VERSION = 1;

export interface Snapshot {
	readonly tasks: readonly Task[];
	readonly datasets: readonly Dataset[];
	readonly statistics: PlatformStatistics;
}

export function decodeSnapshot(value: unknown, fileName: string): Snapshot {
	const json = JsonObject.from(value, fileName, 'invalid-data');

	const version = json.raw('version');
	if (version !== SNAPSHOT_VERSION) {
		invalid(`${fileName}.version`, `must be ${SNAPSHOT_VERSION}, got ${JSON.stringify(version)}`);
	}

	const tasks = json.array('tasks', decodeTask);
	const datasets = json.array('datasets', decodeDataset);
	assertUniqueIds(tasks, `${fileName}.tasks`);
	assertUniqueIds(datasets, `${fileName}.datasets`);

	const taskIds = new Set(tasks.map((task) => task.id));
	datasets.forEach((dataset, index) => {
		if (!taskIds.has(dataset.task.id)) {
			invalid(
				`${fileName}.datasets[${index}].task.id`,
				`no task with ID "${dataset.task.id}" in tasks`
			);
		}
	});

	const statistics = json.optionalObject('statistics');
	return {
		tasks,
		datasets,
		statistics: {
			taskCount: statistics?.has('taskCount') ? statistics.count('taskCount') : tasks.length,
			datasetCount: statistics?.has('datasetCount')
				? statistics.count('datasetCount')
				: datasets.length,
			publicSystemCount: statistics?.optionalCount('publicSystemCount')
		}
	};
}

function decodeTask(value: unknown, path: string): Task {
	const json = JsonObject.from(value, path, 'invalid-data');
	const organizer = json.optionalObject('organizer');
	return {
		id: json.nonEmptyString('id'),
		name: json.nonEmptyString('name'),
		description: json.optionalString('description') ?? '',
		type: oneOf(json, 'type', TASK_TYPES, 'standard'),
		organizer: organizer && {
			id: organizer.nonEmptyString('id'),
			name: organizer.nonEmptyString('name')
		},
		website: checked(json, 'website', httpUrlOrUndefined, 'an http(s) URL'),
		year: checked(json, 'year', yearOrUndefined, 'a year like "2024" or "2023-2024"'),
		featured: json.optionalBoolean('featured') ?? false,
		datasetCount: json.optionalCount('datasetCount'),
		submissionCount: json.optionalCount('submissionCount')
	};
}

function decodeDataset(value: unknown, path: string): Dataset {
	const json = JsonObject.from(value, path, 'invalid-data');
	const task = json.object('task');
	return {
		id: json.nonEmptyString('id'),
		name: json.nonEmptyString('name'),
		task: { id: task.nonEmptyString('id'), name: task.nonEmptyString('name') },
		visibility: oneOf(json, 'visibility', DATASET_VISIBILITIES)
	};
}

function oneOf<const T extends string>(
	json: JsonObject,
	key: string,
	allowed: readonly T[],
	fallback?: T
): T {
	const value = fallback === undefined ? json.string(key) : json.optionalString(key);
	if (value === undefined) return fallback as T;
	if (!(allowed as readonly string[]).includes(value)) {
		invalid(`${json.path}.${key}`, `must be one of ${allowed.join(', ')}, got "${value}"`);
	}
	return value as T;
}

/** An optional string that `normalize` must accept, e.g. a URL. */
function checked(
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

function assertUniqueIds(items: readonly { id: string }[], path: string): void {
	const seen = new Set<string>();
	for (const { id } of items) {
		if (seen.has(id)) invalid(path, `the ID "${id}" is used twice`);
		seen.add(id);
	}
}

function invalid(path: string, message: string): never {
	throw new DataSourceError('invalid-data', `${path}: ${message}`);
}
