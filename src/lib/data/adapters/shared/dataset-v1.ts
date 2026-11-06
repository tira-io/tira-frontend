/**
 * `DatasetV1` (`components.schemas.DatasetV1`): the dataset format of the DRF dataset views. The
 * legacy API serves it at `/v1/datasets/all` and `/v1/datasets/view/{id}`. The v1 target
 * specification gives no response schema for `/v1/datasets`, and its implementation is the same
 * view, so the v1 adapter reads this format too.
 */
import type { Dataset } from '../../model.ts';
import { DataSourceError } from '../../errors.ts';
import { JsonObject, readArray } from '../../internal/json.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';

/** The fields the frontend uses. The schema has more (mirrors, formats, evaluator, …). */
export interface DatasetV1Dto {
	readonly id?: string;
	readonly dataset_id?: string;
	readonly display_name?: string;
	readonly default_task?: string;
	readonly default_task_name?: string;
	readonly is_confidential?: boolean;
	readonly is_deprecated?: boolean;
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
		is_deprecated: json.optionalBoolean('is_deprecated')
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
		visibility: dto.is_confidential ? 'confidential' : 'public'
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
