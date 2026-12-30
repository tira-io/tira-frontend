import { expect, it } from 'vitest';
import { exampleDataset, spotCheckDataset } from './example-dataset.ts';

it('is the first public training dataset of the task, or a placeholder', () => {
	const datasets = [
		{ id: 't-test', name: 'Test' },
		{ id: 't-secret-training', name: 'Secret', visibility: 'confidential' as const },
		{ id: 't-hidden-training', name: 'Hidden', visibility: 'hidden' as const },
		{ id: 't-1-training', name: 'Training 1' },
		{ id: 't-2-training', name: 'Training 2' }
	];
	expect(exampleDataset('t', datasets)).toBe('t/t-1-training');
	expect(exampleDataset('t', datasets.slice(0, 3))).toBe('t/ADD-DATASET-ID-HERE');
});

it('uses the oldest dataset by the date in its ID for the spot check', () => {
	const datasets = [
		{ id: 't-undated-training', name: 'Undated' },
		{ id: 't-20260301-training', name: 'New' },
		{ id: 't-20240115-training', name: 'Old' }
	];
	expect(spotCheckDataset(datasets)).toBe('t-20240115-training');
	expect(spotCheckDataset(datasets.slice(0, 1))).toBe('t-undated-training');
	expect(spotCheckDataset([])).toBe('ADD-DATASET-ID-HERE');
});
