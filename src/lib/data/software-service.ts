import type {
	CodeRepository,
	DockerEnvironment,
	RegistryCredentials,
	ImportableSubmission,
	NewDockerSoftware,
	ReRankingDataset,
	SoftwareDetailsUpdate,
	SoftwareId,
	SoftwareKind,
	SoftwareRunRequest,
	SubmissionDetails,
	TaskId,
	TeamJob,
	TeamSoftwareEntry,
	TeamSoftwareList,
	UploadGroupDetails,
	UploadGroupId
} from './model.ts';
import type { Submitter } from './submission-service.ts';

/**
 * What a team does with its submissions on a task after the submit wizard: Docker and code
 * software (add, describe, run, delete), upload groups (list, describe, delete), its running
 * jobs, and importing submissions from other tasks.
 *
 * Acts for the signed-in user as `submitter.teamId`; the backend checks that the user is a member.
 * Every method rejects with a `DataSourceError` (`unauthorized`, `forbidden`, `not-found`, …).
 * Methods that change something are never retried silently. Call them from components and event
 * handlers and show errors next to the action.
 *
 * Implemented once per backend (legacy API, v1 API, demo), selected with `getSoftwareService()`.
 */
export interface SoftwareService {
	/** The team's software of one kind on the task, and the resources a run can request. */
	listSoftware(submitter: Submitter, taskId: TaskId, kind: SoftwareKind): Promise<TeamSoftwareList>;

	/** One software of the team; `undefined` if it does not exist. */
	getSoftware(
		submitter: Submitter,
		taskId: TaskId,
		softwareId: SoftwareId
	): Promise<TeamSoftwareEntry | undefined>;

	/** Registers an image the team pushed as Docker software and resolves to it. */
	addDockerSoftware(
		submitter: Submitter,
		taskId: TaskId,
		software: NewDockerSoftware
	): Promise<TeamSoftwareEntry>;

	updateSoftware(
		submitter: Submitter,
		taskId: TaskId,
		softwareId: SoftwareId,
		details: SoftwareDetailsUpdate
	): Promise<void>;

	/**
	 * Deletes the software together with all its runs and their evaluations. Cannot be undone.
	 * Rejects if one of the evaluations was reviewed as valid.
	 */
	deleteSoftware(submitter: Submitter, taskId: TaskId, softwareId: SoftwareId): Promise<void>;

	/** Starts the software on a dataset; it runs in the backend (see `listJobs`). */
	runSoftware(submitter: Submitter, taskId: TaskId, request: SoftwareRunRequest): Promise<void>;

	/**
	 * The team's registry and images. `refresh` asks the registry again instead of the backend's
	 * cache, which can take a few seconds; use it on the user's request only.
	 */
	getDockerEnvironment(
		submitter: Submitter,
		taskId: TaskId,
		options?: { readonly refresh?: boolean }
	): Promise<DockerEnvironment>;

	/**
	 * The login of the team's registry; `undefined` if the team has none (e.g. a task without Docker
	 * submissions). Call it when the user reveals the credentials, not when the page opens.
	 */
	getRegistryCredentials(
		submitter: Submitter,
		taskId: TaskId
	): Promise<RegistryCredentials | undefined>;

	/** Datasets whose runs re-rankers of the task can take as input. Public. */
	listReRankingDatasets(taskId: TaskId): Promise<ReRankingDataset[]>;

	/** Creates the Git repository for code submissions and resolves to it. */
	createCodeRepository(
		submitter: Submitter,
		taskId: TaskId,
		options: { readonly owner: string; readonly allowPublicRepository: boolean }
	): Promise<CodeRepository>;

	/** The team's upload groups on the task, imported ones included. */
	listUploadGroups(submitter: Submitter, taskId: TaskId): Promise<UploadGroupDetails[]>;

	/** `undefined` if the group does not exist. */
	getUploadGroup(
		submitter: Submitter,
		taskId: TaskId,
		groupId: UploadGroupId
	): Promise<UploadGroupDetails | undefined>;

	/**
	 * Changes name, description and paper of a group. `metadata` replaces the stored answers to the
	 * upload form; leave it out to keep them.
	 */
	updateUploadGroup(
		submitter: Submitter,
		taskId: TaskId,
		groupId: UploadGroupId,
		details: SubmissionDetails & { readonly metadata?: Readonly<Record<string, unknown>> }
	): Promise<void>;

	/** Removes the group from the team's list. Its runs are kept. */
	deleteUploadGroup(submitter: Submitter, taskId: TaskId, groupId: UploadGroupId): Promise<void>;

	/** The team's jobs on the task that run or wait to run. */
	listJobs(submitter: Submitter, taskId: TaskId): Promise<TeamJob[]>;

	/** Stops a job of the team. */
	stopJob(submitter: Submitter, taskId: TaskId, jobId: string): Promise<void>;

	/** The team's submissions in all tasks, to pick one to import. */
	listImportableSubmissions(submitter: Submitter): Promise<ImportableSubmission[]>;

	/** Copies a submission of the team from another task into this one. Not idempotent. */
	importSubmission(
		submitter: Submitter,
		taskId: TaskId,
		submission: Pick<ImportableSubmission, 'id' | 'kind'>
	): Promise<void>;
}
