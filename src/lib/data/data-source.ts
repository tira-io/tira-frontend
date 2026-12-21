import type {
	Dataset,
	DatasetId,
	EventId,
	IrComponent,
	Leaderboard,
	PlatformStatistics,
	Publication,
	System,
	SystemDetails,
	Task,
	TaskDataset,
	TaskId,
	TeamId,
	TiraEvent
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
	/** The events whose tasks ran on TIRA. Empty if the source does not know any. */
	listEvents(): Promise<TiraEvent[]>;
	/** The publications of all events, and those citing TIRA. */
	listPublications(): Promise<Publication[]>;
	/**
	 * The publications related to one event. Cheap: no catalog of all publications. Empty if the
	 * event does not exist.
	 */
	listEventPublications(eventId: EventId): Promise<Publication[]>;
	/** The TIREx catalog of IR components, as a tree. Empty if the source does not know any. */
	listIrComponents(): Promise<IrComponent[]>;
	/**
	 * Python code that runs a TIREx component with PyTerrier and the TIRA client.
	 * `undefined` if there is no component with this `IrComponent.tirexSubmissionId`, or no snippet.
	 */
	getIrComponentSnippet(tirexSubmissionId: string): Promise<string | undefined>;
}
