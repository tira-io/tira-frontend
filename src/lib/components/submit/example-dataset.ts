import type { TaskDataset, TaskId } from '#lib/data/model.ts';

/**
 * The dataset to try software on with `tira-run`, as `task/dataset`: like the backend chooses it,
 * the first public training dataset of the task, or a placeholder if it has none.
 */
export function exampleDataset(taskId: TaskId, datasets: readonly TaskDataset[]): string {
	const training = datasets.find(
		({ id, visibility = 'public' }) => id.endsWith('-training') && visibility === 'public'
	);
	return `${taskId}/${training?.id ?? 'ADD-DATASET-ID-HERE'}`;
}
