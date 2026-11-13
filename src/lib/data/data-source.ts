import type {
	Dataset,
	DatasetId,
	Leaderboard,
	PlatformStatistics,
	System,
	SystemDetails,
	Task,
	TaskDataset,
	TaskId,
	TeamId
} from './model.ts';

/**
 * Where the frontend gets TIRA data from. Implemented once per backend (legacy API, v1 API, file),
 * selected by `TIRA_DATA_SOURCE` (see `src/env.ts`) and created with `getDataSource()`.
 *
 * Contract for every implementation:
 * - Lists are complete. Paging over the API is the source's job; the UI filters, sorts and pages
 *   in memory.
 * - `get…` resolves to `undefined` if the entity does not exist (or is not visible to the caller).
 * - Every other failure rejects with a `DataSourceError`.
 */
export interface DataSource {
	listTasks(): Promise<Task[]>;
	getTask(id: TaskId): Promise<Task | undefined>;
	listDatasets(): Promise<Dataset[]>;
	/**
	 * The datasets of a task that the caller may see, in the order the source lists them. Cheap: no
	 * catalog of all datasets. Empty if the task does not exist.
	 */
	listTaskDatasets(taskId: TaskId): Promise<TaskDataset[]>;
	getDataset(id: DatasetId): Promise<Dataset | undefined>;
	getStatistics(): Promise<PlatformStatistics>;
	/** The evaluated runs of a task on one of its datasets; empty if there are none. */
	getLeaderboard(taskId: TaskId, datasetId: DatasetId): Promise<Leaderboard>;
	/** The public systems of all tasks. */
	listSystems(): Promise<System[]>;
	/** `undefined` if the system does not exist or has no details (only Docker systems have). */
	getSystem(team: TeamId, name: string): Promise<SystemDetails | undefined>;
}
