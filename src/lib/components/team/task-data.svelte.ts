/**
 * The task and its datasets for the Submissions pages, from the task layout's data, which is
 * streamed (a promise with an API, the value itself when prerendered). Create it while a component
 * is initialized; it follows the data when the page navigates.
 */
import type { Streamed } from '#lib/data/index.ts';
import type { Task, TaskDataset } from '#lib/data/model.ts';

export interface StreamedTaskData {
	readonly task: Streamed<Task>;
	readonly datasets: Streamed<TaskDataset[]>;
}

export class TaskData {
	/** `undefined` until it arrives. */
	task: Task | undefined = $state.raw();
	/** Empty until they arrive, or if they failed (the task's own pages report that). */
	datasets: readonly TaskDataset[] = $state.raw([]);

	constructor(data: () => StreamedTaskData) {
		$effect(() => {
			const { task, datasets } = data();
			let current = true;
			void Promise.resolve(task).then(
				(value) => current && (this.task = value),
				() => {}
			);
			void Promise.resolve(datasets).then(
				(value) => current && (this.datasets = value),
				() => {}
			);
			return () => (current = false);
		});
	}
}
