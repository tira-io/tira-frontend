/**
 * Saving a dataset from its form: update it, then upload the chosen files. These are separate
 * requests, so a failed upload leaves the new settings saved. That is reported as a `PartialSave`,
 * which the page handles differently: the settings are already saved, so only the upload is left.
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

export async function saveDataset(
	service: AdminService,
	taskId: TaskId,
	{ settings, uploads }: DatasetSubmission
): Promise<void> {
	const id = settings.id;
	await service.updateDataset(settings);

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
}
