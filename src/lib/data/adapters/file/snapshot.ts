/**
 * The data file format: the domain model as JSON, so a file can be written by hand without knowing
 * any API. See the "Data sources" section of the README for an example.
 *
 * Validation is strict, because a file is written by people: a wrong value fails with its path
 * instead of being dropped, IDs must be unique and every dataset's task must exist.
 */
import { DataSourceError } from '../../errors.ts';
import {
	DATASET_PARTS,
	DATASET_VISIBILITIES,
	TASK_TYPES,
	type Dataset,
	type DatasetDownload,
	type FileDirectory,
	type FileNode,
	type PlatformStatistics,
	type RichText,
	type Task
} from '../../model.ts';
import { JsonObject, readArray } from '../../internal/json.ts';
import { httpUrlOrUndefined, yearOrUndefined } from '../../internal/normalize.ts';
import { plainTextToRichText } from '../../internal/rich-text.ts';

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
		visibility: oneOf(json, 'visibility', DATASET_VISIBILITIES),
		description: json.has('description')
			? decodeRichText(json.raw('description'), `${path}.description`)
			: undefined,
		irDatasetsIds: json.has('irDatasetsIds') ? json.array('irDatasetsIds', nonEmptyString) : [],
		chatnoirIndex: json.optionalNonEmptyString('chatnoirIndex'),
		downloads: json.has('downloads') ? json.array('downloads', decodeDownload) : [],
		files: json.has('files') ? json.array('files', decodeDirectory) : undefined
	};
}

/** Plain text (paragraphs separated by blank lines) or `RichText`: `[[{ "text": "…", "href": "…" }]]`. */
function decodeRichText(value: unknown, path: string): RichText {
	if (typeof value === 'string') return plainTextToRichText(value);
	return readArray(
		value,
		path,
		(paragraph, paragraphPath) =>
			readArray(
				paragraph,
				paragraphPath,
				(span, spanPath) => {
					const json = JsonObject.from(span, spanPath, 'invalid-data');
					const href = checked(json, 'href', httpUrlOrUndefined, 'an http(s) URL');
					return { text: json.string('text'), ...(href ? { href } : {}) };
				},
				'invalid-data'
			),
		'invalid-data'
	);
}

function decodeDownload(value: unknown, path: string): DatasetDownload {
	const json = JsonObject.from(value, path, 'invalid-data');
	const url = checked(json, 'url', httpUrlOrUndefined, 'an http(s) URL');
	if (!url) invalid(`${path}.url`, 'is required');
	const fileName = json.optionalNonEmptyString('fileName');
	const md5 = json.optionalNonEmptyString('md5');
	return {
		part: oneOf(json, 'part', DATASET_PARTS),
		source: json.nonEmptyString('source'),
		url,
		...(fileName ? { fileName } : {}),
		...(md5 ? { md5 } : {})
	};
}

function decodeDirectory(value: unknown, path: string): FileDirectory {
	const node = decodeFileNode(value, path);
	if (node.kind !== 'directory') invalid(`${path}.kind`, 'must be "directory"');
	return node;
}

function decodeFileNode(value: unknown, path: string): FileNode {
	const json = JsonObject.from(value, path, 'invalid-data');
	const kind = oneOf(json, 'kind', ['directory', 'file'] as const);
	const name = json.nonEmptyString('name');
	if (kind === 'directory') {
		return {
			kind,
			name,
			children: json.has('children') ? json.array('children', decodeFileNode) : [],
			truncated: json.optionalBoolean('truncated') ?? false
		};
	}
	const size = json.optionalCount('size');
	const md5 = json.optionalNonEmptyString('md5');
	return { kind, name, ...(size !== undefined ? { size } : {}), ...(md5 ? { md5 } : {}) };
}

function nonEmptyString(value: unknown, path: string): string {
	if (typeof value !== 'string' || !value.trim()) invalid(path, 'must be a non-empty string');
	return value;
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
