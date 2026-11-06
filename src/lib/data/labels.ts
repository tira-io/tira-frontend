import type { DatasetVisibility, TaskType } from './model.ts';

/** How the UI names the model's enum values. */
export const DATASET_VISIBILITY_LABELS: Record<DatasetVisibility, string> = {
	public: 'Public Training',
	confidential: 'Private Test'
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
	standard: 'Standard',
	ir: 'Information retrieval'
};
