import type {
	DatasetId,
	DatasetPart,
	DatasetSettings,
	DeletedTask,
	ManagedDataset,
	MissingReviews,
	OrganizerId,
	RegisteredTeam,
	RunningJob,
	SoftwareExecution,
	TaskId,
	TaskSettings,
	TeamSoftware,
	Worker
} from './model.ts';

/**
 * What organizers of a task, and admins, do in the task's Admin area: change the task and its
 * datasets, and watch reviews, teams and jobs.
 *
 * Like `SubmissionService`, it acts for the signed-in user, and every method rejects with a
 * `DataSourceError`: `forbidden` when the user may not do it (organizers cannot see workers,
 * team software and executions; only admins can), `unauthorized` when the session has ended.
 * Call it from components and event handlers, and show errors next to the action.
 *
 * Implemented once per backend (legacy API, v1 API, demo), selected with `getAdminService()`.
 */
export interface AdminService {
	getTaskSettings(taskId: TaskId): Promise<TaskSettings>;

	/** Creates the task for the organizer and resolves to its ID. */
	createTask(organizerId: OrganizerId, settings: TaskSettings): Promise<TaskId>;

	updateTask(settings: TaskSettings): Promise<void>;

	/** The datasets of the task, as they are now (never cached). */
	listDatasets(taskId: TaskId): Promise<ManagedDataset[]>;

	getDatasetSettings(datasetId: DatasetId): Promise<DatasetSettings>;

	updateDataset(settings: DatasetSettings): Promise<void>;

	/** Replaces the inputs or truths of a dataset with the content of a ZIP file. */
	uploadDatasetFile(
		taskId: TaskId,
		datasetId: DatasetId,
		part: DatasetPart,
		file: Blob
	): Promise<void>;

	/** Removes the dataset from the task. Runs on it are kept by the backend. */
	deleteDataset(datasetId: DatasetId): Promise<void>;

	/**
	 * Admins only. Hides the task for everyone but admins. Rejects with the backend's message while
	 * the task still has datasets that are not deleted. Runs and registrations are kept.
	 */
	deleteTask(taskId: TaskId): Promise<void>;

	/** Admins only. The tasks that were deleted. */
	listDeletedTasks(): Promise<DeletedTask[]>;

	/** Admins only. Brings a deleted task back, under its original ID, and resolves to that ID. */
	restoreTask(deletedTaskId: TaskId): Promise<TaskId>;

	/** Where to download the inputs or truths of a dataset as a ZIP. No request is made. */
	getDatasetDownloadUrl(
		dataset: { id: DatasetId; split: 'training' | 'test' },
		part: DatasetPart
	): string;

	listMissingReviews(taskId: TaskId): Promise<MissingReviews[]>;
	listRegisteredTeams(taskId: TaskId): Promise<RegisteredTeam[]>;
	/** Admins only. */
	listTeamSoftware(taskId: TaskId): Promise<TeamSoftware[]>;
	/** Admins only. */
	listSoftwareExecutions(taskId: TaskId): Promise<SoftwareExecution[]>;
	listRunningJobs(taskId: TaskId): Promise<RunningJob[]>;
	/** Admins only. The workers serve all tasks. */
	listWorkers(): Promise<Worker[]>;
}
