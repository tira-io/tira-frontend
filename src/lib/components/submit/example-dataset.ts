import type { TaskDataset, TaskId } from '#lib/data/model.ts';

/**
 * The dataset for the spot check of a code submission: the oldest one the task lists (it lists no
 * deprecated ones), by the creation date `YYYYMMDD` inside the ID, e.g. `task-20240115-training`.
 * IDs without a date count as newest, so the first one wins if none has a date.
 */
export function spotCheckDataset(datasets: readonly TaskDataset[]): string {
	const dateOf = ({ id }: TaskDataset) => /(?<!\d)(\d{8})(?!\d)/.exec(id)?.[1] ?? '99999999';
	const oldest = [...datasets].sort((a, b) => dateOf(a).localeCompare(dateOf(b)))[0];
	return oldest?.id ?? 'ADD-DATASET-ID-HERE';
}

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
