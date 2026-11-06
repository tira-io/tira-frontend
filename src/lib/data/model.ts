/**
 * The frontend's domain model: what TIRA data means to the UI, independent of any backend.
 *
 * Rules that keep this model stable while the APIs change:
 * - Only adapters (`legacy/`, `v1/`, `file/`) know wire formats. They translate API responses into
 *   these types; components and routes never see a DTO.
 * - Names describe the domain, not an API (`submissionCount`, not `software_count`).
 * - A required field is something every source can provide. An optional field is `undefined` when
 *   the active source does not provide it, so the UI can hide it instead of showing a wrong value.
 * - Values are normalised: IDs are opaque strings, URLs are checked to be http(s), flags are
 *   booleans and enums are closed string unions.
 * - Everything is `readonly`. Data from a source is a snapshot; changes go through the source.
 */

/** Opaque identifiers chosen by the backend. Never parse them. */
export type TaskId = string;
export type DatasetId = string;
export type OrganizerId = string;

/** A reference to another entity with the name to show, so a link needs no extra request. */
export interface EntityRef<Id extends string = string> {
	readonly id: Id;
	readonly name: string;
}

export type OrganizerRef = EntityRef<OrganizerId>;
export type TaskRef = EntityRef<TaskId>;

/** `ir`: an information retrieval task (runs are rankings, evaluated with IR measures). */
export const TASK_TYPES = ['standard', 'ir'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export interface Task {
	readonly id: TaskId;
	readonly name: string;
	/** Plain text. */
	readonly description: string;
	readonly type: TaskType;
	/** The organizer hosting the task. Absent if the organizer was removed. */
	readonly organizer?: OrganizerRef;
	/** Website of the task or its event; always an http(s) URL. */
	readonly website?: string;
	/** Edition of the task, `2024` or a range like `2023-2024`. */
	readonly year?: string;
	/** Whether the task is highlighted at the top of the task list. */
	readonly featured: boolean;
	readonly datasetCount?: number;
	/** Number of submitted systems (software). */
	readonly submissionCount?: number;
}

/**
 * Who can access a dataset's inputs. In TIRA, public datasets are usually the training data and
 * confidential datasets the test data, whose inputs only the evaluation sees.
 */
export const DATASET_VISIBILITIES = ['public', 'confidential'] as const;
export type DatasetVisibility = (typeof DATASET_VISIBILITIES)[number];

export interface Dataset {
	/** The TIRA dataset ID, also used by the TIRA CLI, e.g. `clueweb22-transfer-english-20240101-training`. */
	readonly id: DatasetId;
	readonly name: string;
	/** The task the dataset belongs to. */
	readonly task: TaskRef;
	readonly visibility: DatasetVisibility;
}

/** Platform-wide numbers. A count the source cannot provide is absent. */
export interface PlatformStatistics {
	readonly taskCount: number;
	readonly datasetCount: number;
	readonly publicSystemCount?: number;
}
