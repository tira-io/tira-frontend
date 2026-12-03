/**
 * Saving a dataset from its form: create or update it, then upload the chosen files. These are
 * separate requests, so a failure after the first one leaves a saved dataset behind. That is
 * reported as a `PartialSave`, which the page handles differently: the form must not offer to
 * save again, or a second dataset would be created.
 */
import type { AdminService } from '#lib/data/admin-service.ts';
import type { DatasetId, TaskId } from '#lib/data/model.ts';
import type { DatasetSubmission } from './dataset-form.svelte.ts';

export class PartialSave extends Error {
	readonly datasetId: DatasetId;

	constructor(datasetId: DatasetId, message: string, cause: unknown) {
		super(message, { cause });
		this.name = 'PartialSave';
		this.datasetId = datasetId;
	}
}

/** Resolves to the ID of the saved dataset. */
export async function saveDataset(
	service: AdminService,
	taskId: TaskId,
	mode: 'create' | 'edit',
	{ settings, source, uploads }: DatasetSubmission
): Promise<DatasetId> {
	let id = settings.id;
	if (mode === 'create') {
		id = await service.createDataset(taskId, settings, source);
	} else {
		await service.updateDataset(settings);
	}

	for (const { part, file } of uploads) {
		try {
			await service.uploadDatasetFile(taskId, id, part, file);
		} catch (cause) {
			const what = part === 'inputs' ? 'inputs' : 'truth';
			const detail = cause instanceof Error ? cause.message : String(cause);
			throw new PartialSave(
				id,
				`The dataset ${id} was saved, but uploading its ${what} (${file.name}) failed: ${detail}. Upload the file again from Edit.`,
				cause
			);
		}
	}
	return id;
}
