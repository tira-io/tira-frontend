import { describe, expect, it, vi } from 'vitest';
import type { AdminService } from '#lib/data/admin-service.ts';
import type { DatasetSettings } from '#lib/data/model.ts';
import type { DatasetSubmission } from './dataset-form.svelte.ts';
import { PartialSave, saveDataset } from './save-dataset.ts';

const settings = { id: 'news-test' } as DatasetSettings;

function fakeService(upload: AdminService['uploadDatasetFile'] = async () => {}) {
	return {
		updateDataset: vi.fn(async () => {}),
		uploadDatasetFile: vi.fn(upload)
	} as unknown as AdminService & {
		updateDataset: ReturnType<typeof vi.fn>;
		uploadDatasetFile: ReturnType<typeof vi.fn>;
	};
}

const inputs = new File(['x'], 'inputs.zip');
const truths = new File(['y'], 'truths.zip');
const submission: DatasetSubmission = {
	settings,
	uploads: [
		{ part: 'inputs', file: inputs },
		{ part: 'truths', file: truths }
	]
};

describe('saveDataset', () => {
	it('updates the dataset, then uploads its files', async () => {
		const service = fakeService();

		await saveDataset(service, 'news', submission);

		expect(service.updateDataset).toHaveBeenCalledWith(settings);
		expect(service.uploadDatasetFile.mock.calls).toEqual([
			['news', 'news-test', 'inputs', inputs],
			['news', 'news-test', 'truths', truths]
		]);
	});

	it('reports a failed upload after saving as a partial save, naming the file', async () => {
		const service = fakeService(async (_task, _dataset, part) => {
			if (part === 'truths') throw new Error('Too large');
		});

		const error = await saveDataset(service, 'news', submission).catch((e) => e);
		expect(error).toBeInstanceOf(PartialSave);
		expect(error.datasetId).toBe('news-test');
		expect(error.message).toContain('truth (truths.zip) failed: Too large');
	});

	it('lets a failure to save the dataset itself through unchanged', async () => {
		const service = fakeService();
		const failure = new Error('refused');
		service.updateDataset.mockRejectedValueOnce(failure);

		await expect(saveDataset(service, 'news', submission)).rejects.toBe(failure);
		expect(service.uploadDatasetFile).not.toHaveBeenCalled();
	});
});
