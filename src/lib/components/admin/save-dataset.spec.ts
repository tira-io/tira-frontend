import { describe, expect, it, vi } from 'vitest';
import type { AdminService } from '#lib/data/admin-service.ts';
import type { DatasetSettings } from '#lib/data/model.ts';
import type { DatasetSubmission } from './dataset-form.svelte.ts';
import { PartialSave, saveDataset } from './save-dataset.ts';

const settings = { id: 'news-test' } as DatasetSettings;

function fakeService(upload: AdminService['uploadDatasetFile'] = async () => {}) {
	return {
		createDataset: vi.fn(async () => 'news-20250101-test'),
		updateDataset: vi.fn(async () => {}),
		uploadDatasetFile: vi.fn(upload)
	} as unknown as AdminService & {
		createDataset: ReturnType<typeof vi.fn>;
		updateDataset: ReturnType<typeof vi.fn>;
		uploadDatasetFile: ReturnType<typeof vi.fn>;
	};
}

const inputs = new File(['x'], 'inputs.zip');
const truths = new File(['y'], 'truths.zip');
const submission: DatasetSubmission = {
	settings,
	source: { kind: 'later' },
	uploads: [
		{ part: 'inputs', file: inputs },
		{ part: 'truths', file: truths }
	]
};

describe('saveDataset', () => {
	it('creates the dataset, then uploads its files under the ID TIRA gave it', async () => {
		const service = fakeService();

		expect(await saveDataset(service, 'news', 'create', submission)).toBe('news-20250101-test');
		expect(service.createDataset).toHaveBeenCalledWith('news', settings, { kind: 'later' });
		expect(service.uploadDatasetFile.mock.calls).toEqual([
			['news', 'news-20250101-test', 'inputs', inputs],
			['news', 'news-20250101-test', 'truths', truths]
		]);
	});

	it('updates an existing dataset under its own ID', async () => {
		const service = fakeService();

		expect(await saveDataset(service, 'news', 'edit', { ...submission, uploads: [] })).toBe(
			'news-test'
		);
		expect(service.updateDataset).toHaveBeenCalledWith(settings);
		expect(service.createDataset).not.toHaveBeenCalled();
	});

	it('reports a failed upload after saving as a partial save, naming the file', async () => {
		const service = fakeService(async (_task, _dataset, part) => {
			if (part === 'truths') throw new Error('Too large');
		});

		const error = await saveDataset(service, 'news', 'create', submission).catch((e) => e);
		expect(error).toBeInstanceOf(PartialSave);
		expect(error.datasetId).toBe('news-20250101-test');
		expect(error.message).toContain('truth (truths.zip) failed: Too large');
	});

	it('lets a failure to save the dataset itself through unchanged', async () => {
		const service = fakeService();
		const failure = new Error('refused');
		service.createDataset.mockRejectedValueOnce(failure);

		await expect(saveDataset(service, 'news', 'create', submission)).rejects.toBe(failure);
		expect(service.uploadDatasetFile).not.toHaveBeenCalled();
	});
});
