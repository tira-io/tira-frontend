/**
 * `DatasetV1` (`components.schemas.DatasetV1`): the dataset format of the DRF dataset views. The
 * legacy API serves it at `/v1/datasets/all` and `/v1/datasets/view/{id}`. The v1 target
 * specification gives no response schema for `/v1/datasets`, and its implementation is the same
 * view, so the v1 adapter reads this format too.
 */
import {
	DATASET_PARTS,
	type Dataset,
	type DatasetDownload,
	type FileDirectory,
	type FileNode
} from '../../model.ts';
import { DataSourceError } from '../../errors.ts';
import { JsonObject, readArray } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { htmlToRichText } from '../../internal/rich-text.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';

/**
 * The fields the frontend uses. The schema has more (formats, evaluator, …).
 *
 * `mirrors` and `file_listing` have no schema in the specification (`additionalProperties`); their
 * shape here is taken from the live API (www.tira.io, November 2026):
 *
 * ```json
 * "mirrors": {
 *   "inputs": { "Zenodo": "https://zenodo.org/…/inputs.jsonl" }, "truths": { "Zenodo": "…" },
 *   "inputs-md5_sum": "57b5…", "inputs-rename_to": "inputs.jsonl"
 * },
 * "file_listing": [
 *   { "title": "$inputDir", "children": [
 *     { "title": "inputs.jsonl (size: 40649; md5sum: 57b5…)", "size": 40649, "md5sum": "57b5…" },
 *     { "title": "subdir", "children": [ … ] },
 *     { "title": "..." }
 *   ] }
 * ]
 * ```
 *
 * They are read leniently: a part that does not match is left out, the dataset is kept.
 */
export interface DatasetV1Dto {
	readonly id?: string;
	readonly dataset_id?: string;
	readonly display_name?: string;
	readonly default_task?: string;
	readonly default_task_name?: string;
	readonly is_confidential?: boolean;
	readonly is_deprecated?: boolean;
	/** Rendered HTML. */
	readonly description?: string;
	readonly ir_datasets_id?: string | readonly string[];
	readonly chatnoir_id?: string;
	readonly mirrors?: unknown;
	readonly file_listing?: unknown;
}

export function decodeDatasetV1(value: unknown, path: string): DatasetV1Dto {
	const json = JsonObject.from(value, path);
	return {
		id: json.optionalNonEmptyString('id'),
		dataset_id: json.optionalNonEmptyString('dataset_id'),
		display_name: json.optionalNonEmptyString('display_name'),
		default_task: json.optionalNonEmptyString('default_task'),
		default_task_name: json.optionalNonEmptyString('default_task_name'),
		is_confidential: json.optionalBoolean('is_confidential'),
		is_deprecated: json.optionalBoolean('is_deprecated'),
		description: json.optionalString('description'),
		ir_datasets_id: stringOrStrings(json.raw('ir_datasets_id')),
		chatnoir_id: json.optionalNonEmptyString('chatnoir_id'),
		mirrors: json.raw('mirrors'),
		file_listing: json.raw('file_listing')
	};
}

export function toDataset(dto: DatasetV1Dto, path: string): Dataset {
	// `dataset_id` is the TIRA ID; `id` is the same value in the DRF serializer.
	const id = dto.dataset_id ?? dto.id;
	if (!id) throw new DataSourceError('invalid-response', `${path}: the dataset has no ID`);
	if (!dto.default_task) {
		throw new DataSourceError('invalid-response', `${path}: dataset "${id}" has no default_task`);
	}
	return {
		id,
		name: dto.display_name ?? id,
		task: { id: dto.default_task, name: dto.default_task_name ?? dto.default_task },
		visibility: dto.is_confidential ? 'confidential' : 'public',
		description: richTextOrUndefined(dto.description),
		irDatasetsIds:
			typeof dto.ir_datasets_id === 'string'
				? [dto.ir_datasets_id]
				: [...(dto.ir_datasets_id ?? [])],
		chatnoirIndex: dto.chatnoir_id,
		downloads: toDownloads(dto.mirrors),
		files: toFiles(dto.file_listing)
	};
}

function stringOrStrings(value: unknown): string | string[] | undefined {
	if (typeof value === 'string') return value.trim() || undefined;
	if (!Array.isArray(value)) return undefined;
	const strings = value.filter(
		(item): item is string => typeof item === 'string' && item.trim() !== ''
	);
	return strings.length > 0 ? strings : undefined;
}

function richTextOrUndefined(html: string | undefined) {
	const text = html ? htmlToRichText(html) : [];
	return text.length > 0 ? text : undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** `{ inputs: { Zenodo: url }, "inputs-md5_sum": …, "inputs-rename_to": … }` → downloads. */
function toDownloads(mirrors: unknown): DatasetDownload[] {
	if (!isRecord(mirrors)) return [];
	return DATASET_PARTS.flatMap((part) => {
		const sources = mirrors[part];
		if (!isRecord(sources)) return [];
		const md5 = mirrors[`${part}-md5_sum`];
		const fileName = mirrors[`${part}-rename_to`];
		return Object.entries(sources).flatMap(([source, value]) => {
			const url = typeof value === 'string' ? httpUrlOrUndefined(value) : undefined;
			if (!url) return [];
			return [
				{
					part,
					source,
					url,
					...(typeof fileName === 'string' && fileName ? { fileName } : {}),
					...(typeof md5 === 'string' && md5 ? { md5 } : {})
				}
			];
		});
	});
}

/** The listing marks a cut-short directory with an entry titled `...`. */
const MORE = '...';

/** `[{ title: "$inputDir", children: [...] }]` → one directory per mount point. */
function toFiles(listing: unknown): FileDirectory[] | undefined {
	if (!Array.isArray(listing)) return undefined;
	const roots = listing.map(toNode).filter((node) => node?.kind === 'directory');
	return roots.length > 0 ? (roots as FileDirectory[]) : undefined;
}

function toNode(value: unknown): FileNode | undefined {
	if (!isRecord(value) || typeof value.title !== 'string') return undefined;
	const title = value.title.trim();
	if (Array.isArray(value.children) || title.startsWith('$')) {
		const entries = Array.isArray(value.children) ? value.children : [];
		const children = entries.map(toNode).filter((node): node is FileNode => node !== undefined);
		return {
			kind: 'directory',
			name: title,
			children: children.filter((node) => node.name !== MORE),
			truncated: children.some((node) => node.name === MORE)
		};
	}
	// The title repeats size and checksum: `inputs.jsonl (size: 40649; md5sum: 57b5…)`.
	const name = title.replace(/\s*\(size:[^)]*\)\s*$/, '');
	const size = value.size;
	const md5 = value.md5sum;
	return {
		kind: 'file',
		name,
		...(Number.isInteger(size) && (size as number) >= 0 ? { size: size as number } : {}),
		...(typeof md5 === 'string' && md5 ? { md5 } : {})
	};
}

/** Decodes one list item; `undefined` for a deprecated dataset. */
export function toActiveDataset(item: unknown, path: string): Dataset | undefined {
	const dto = decodeDatasetV1(item, path);
	return dto.is_deprecated ? undefined : toDataset(dto, path);
}

/** Decodes a list response, leaving out deprecated and invalid datasets. */
export function toDatasets(items: readonly unknown[], label: string): Dataset[] {
	return skipInvalid(items, toActiveDataset, label).filter((dataset) => dataset !== undefined);
}

/** Decodes a list response body. */
export function toDatasetList(body: unknown, label: string): Dataset[] {
	return toDatasets(
		readArray(body, label, (item) => item),
		label
	);
}
