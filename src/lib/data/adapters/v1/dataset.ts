/** `datasets` resources of the v1 API. */
import { DataSourceError } from '../../errors.ts';
import { DATASET_VISIBILITIES, type Dataset, type DatasetVisibility } from '../../model.ts';
import { markdownToRichText } from '../../internal/rich-text.ts';
import type { Resource } from './json-api.ts';

/**
 * The name of the task needs `include=task`. The API has neither the mirrors of a dataset nor a
 * listing of its files.
 */
export function toDataset({ id, attributes, related }: Resource, path: string): Dataset {
	const task = related('task');
	if (!task) throw new DataSourceError('invalid-response', `${path}: dataset "${id}" has no task`);
	const description = markdownToRichText(attributes.optionalString('description') ?? '');
	return {
		id,
		name: attributes.optionalNonEmptyString('name') ?? id,
		task: { id: task.id, name: task.attributes?.optionalNonEmptyString('name') ?? task.id },
		visibility: toVisibility(attributes.string('access'), path),
		description: description.length > 0 ? description : undefined,
		irDatasetsIds: attributes.nonEmptyStrings('irDatasetsIds'),
		chatnoirIndex: attributes.optionalNonEmptyString('chatnoirIndex'),
		downloads: []
	};
}

/** The API names the levels of access like the model. */
function toVisibility(access: string, path: string): DatasetVisibility {
	const visibility = DATASET_VISIBILITIES.find((known) => known === access);
	if (!visibility) {
		throw new DataSourceError('invalid-response', `${path}: unknown access "${access}"`);
	}
	return visibility;
}
