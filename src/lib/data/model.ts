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
export type EventId = string;
export type PublicationId = string;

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
	readonly description?: RichText;
	/** IDs in the `ir_datasets` catalog, e.g. `argsme/2020-04-01/touche-2020-task-1`. Empty if not linked. */
	readonly irDatasetsIds: readonly string[];
	/** Name of the ChatNoir index to search the documents, e.g. `cw09`. */
	readonly chatnoirIndex?: string;
	/** Copies of the data on other platforms, e.g. Zenodo. */
	readonly downloads: readonly DatasetDownload[];
	/** The files of the dataset, by mount point (`$inputDir`, …). Absent if the source has no listing. */
	readonly files?: readonly FileDirectory[];
}

/**
 * A dataset as its task lists it: enough to pick and name it. Task pages use this instead of
 * `Dataset`, because the task endpoint of the legacy API only sends ID and name, and loading the
 * full catalog for that would cost far more (all datasets, several seconds).
 */
export interface TaskDataset {
	readonly id: DatasetId;
	readonly name: string;
	/** Absent if the source does not send it with the task's datasets. */
	readonly visibility?: DatasetVisibility;
}

/** `inputs` are what systems get; `truths` are the labels the evaluation compares against. */
export const DATASET_PARTS = ['inputs', 'truths'] as const;
export type DatasetPart = (typeof DATASET_PARTS)[number];

export interface DatasetDownload {
	readonly part: DatasetPart;
	/** Where the copy is hosted, e.g. `Zenodo`. */
	readonly source: string;
	/** Always an http(s) URL. */
	readonly url: string;
	/** Name of the file once downloaded, e.g. `inputs.jsonl`. */
	readonly fileName?: string;
	readonly md5?: string;
}

export type FileNode = FileDirectory | FileItem;

export interface FileDirectory {
	readonly kind: 'directory';
	readonly name: string;
	readonly children: readonly FileNode[];
	/** The listing of this directory was cut short; it has more entries than `children`. */
	readonly truncated: boolean;
}

export interface FileItem {
	readonly kind: 'file';
	readonly name: string;
	/** In bytes. */
	readonly size?: number;
	readonly md5?: string;
}

/**
 * Formatted text without HTML: paragraphs of text spans, each optionally a link. Sources convert
 * their markup into it, so the UI never renders HTML from a backend (no XSS).
 */
export type RichText = readonly Paragraph[];
export type Paragraph = readonly TextSpan[];

export interface TextSpan {
	readonly text: string;
	/** Makes the span a link; always an http(s) URL. */
	readonly href?: string;
}

/** Platform-wide numbers. A count the source cannot provide is absent. */
export interface PlatformStatistics {
	readonly taskCount: number;
	readonly datasetCount: number;
	readonly publicSystemCount?: number;
}

/**
 * One edition of a lab, workshop or conference at which shared tasks on TIRA were presented, e.g.
 * `PAN @ CLEF 2026`. Not called `Event`, which is the DOM's.
 */
export interface TiraEvent {
	readonly id: EventId;
	readonly name: string;
	/** Spells out an abbreviated name, e.g. `Workshop on Scholarly Information Access`. */
	readonly fullName?: string;
	/** The series the event is an edition of, e.g. `PAN`. Absent for a single event. */
	readonly series?: string;
	/** The conference that hosts the event, e.g. `CLEF`. */
	readonly venue?: string;
	readonly year: number;
	readonly dates?: DateRange;
	readonly location?: EventLocation;
	/** Plain text. */
	readonly description?: string;
	/** Always an http(s) URL. */
	readonly website?: string;
	/** URL of the logo of the event, or of the conference that hosts it, served with the app. */
	readonly logo?: string;
	/** The tasks of the event that ran on TIRA. */
	readonly taskIds: readonly TaskId[];
	/** Papers in which the organizers describe the event or one of its tasks. */
	readonly overviewPaperCount: number;
	/** All publications related to the event: overview, participant and citing papers. */
	readonly paperCount: number;
}

/** Calendar days (`YYYY-MM-DD`), both inclusive. */
export interface DateRange {
	readonly start: string;
	readonly end: string;
}

export interface EventLocation {
	readonly city: string;
	readonly country: string;
}

/**
 * How a publication relates to an event: the organizers' `overview`, the paper of a `participant`,
 * or a paper `citing` the overview papers.
 */
export const EVENT_RELATIONS = ['overview', 'participant', 'citing'] as const;
export type EventRelation = (typeof EVENT_RELATIONS)[number];

/** Where a publication can be read or looked up, the full text first. */
export const PUBLICATION_PLATFORMS = ['pdf', 'ir-anthology', 'dblp', 'doi', 'openalex'] as const;
export type PublicationPlatform = (typeof PUBLICATION_PLATFORMS)[number];

/** A paper about a TIRA event, by one of its participants, or citing an event or TIRA itself. */
export interface Publication {
	readonly id: PublicationId;
	readonly title: string;
	readonly year: number;
	/** The journal, conference or proceedings, e.g. `EMNLP`. */
	readonly venue?: string;
	/** The events it relates to, each at most once. Empty if it only cites TIRA. */
	readonly events: readonly PublicationEvent[];
	/** It cites TIRA itself, not only a task. */
	readonly citesTira: boolean;
	/** At most one per platform, in the order of `PUBLICATION_PLATFORMS`. */
	readonly links: readonly PublicationLink[];
}

/** Only the ID of the event: views that name events load them anyway. */
export interface PublicationEvent {
	readonly eventId: EventId;
	readonly relation: EventRelation;
}

export interface PublicationLink {
	readonly platform: PublicationPlatform;
	/** Always an http(s) URL. */
	readonly url: string;
}

/** The team (in TIRA: its virtual machine) that owns a system. Also its display name. */
export type TeamId = string;

/**
 * How a system was submitted: `docker` images that TIRA runs, software in a team's `vm` (TIRA's
 * first generation), or run files that the team `upload`ed.
 */
export const SYSTEM_KINDS = ['docker', 'vm', 'upload'] as const;
export type SystemKind = (typeof SYSTEM_KINDS)[number];

/**
 * A public system: software or uploaded runs of a team with at least one positively reviewed,
 * published run. A team and the system's name identify it.
 */
export interface System {
	readonly team: TeamId;
	readonly name: string;
	readonly kind: SystemKind;
	/** The tasks the system was submitted to. Only IDs: the source sends no task names. */
	readonly taskIds: readonly TaskId[];
}

/** What a public Docker system runs. Other kinds of systems have no details. */
export interface SystemDetails {
	readonly team: TeamId;
	readonly name: string;
	readonly taskId: TaskId;
	/** Plain text. */
	readonly description?: string;
	/** The public Docker image, e.g. `docker.io/webis/…:tag`. */
	readonly image?: string;
	/** The command the image runs, with placeholders like `$inputDataset` and `$outputDir`. */
	readonly command?: string;
	/** Paper describing the system; always an http(s) URL. */
	readonly paperUrl?: string;
	/** The system re-ranks the output of another system (IR tasks). */
	readonly reRanker: boolean;
}

export type RunId = string;

/** A score that the evaluation computes, e.g. `nDCG@10` or `micro-f`. */
export interface Measure {
	/** Key of the score in `LeaderboardEntry.scores`. */
	readonly key: string;
	readonly label: string;
	/** Whether larger values are better (most measures) or smaller ones (errors, runtimes). */
	readonly better: 'higher' | 'lower';
}

/** Whether an organizer checked the run: `valid`, `invalid`, or not yet. */
export const REVIEW_STATES = ['valid', 'invalid', 'unreviewed'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

/** One evaluated run of a team on a dataset. */
export interface LeaderboardEntry {
	/** Unique within the leaderboard. */
	readonly id: string;
	readonly runId: RunId;
	readonly team: {
		readonly id: string;
		readonly name: string;
		/** Page of the team, always an http(s) URL. */
		readonly url?: string;
	};
	/** Name of the software that produced the run. */
	readonly approach?: string;
	/** `upload`: the team uploaded the run file; `software`: TIRA ran the team's software. */
	readonly submission: 'software' | 'upload';
	readonly review: ReviewState;
	/** Shown to everyone on the leaderboard. */
	readonly published: boolean;
	/** The run's output is hidden from the team (e.g. on confidential test data). */
	readonly blinded: boolean;
	/** The run belongs to a team of the signed-in user. */
	readonly ownedByViewer: boolean;
	/** Scores by `Measure.key`. A measure the run has no score for is absent. */
	readonly scores: Readonly<Record<string, number>>;
	readonly links: {
		/** Download of the run's output. */
		readonly download?: string;
		/** The run as a search result page. */
		readonly serp?: string;
		/** Source code of the software. */
		readonly code?: string;
	};
}

export interface Leaderboard {
	readonly datasetId: DatasetId;
	readonly measures: readonly Measure[];
	/** The order the organizers chose, e.g. the main measure descending. */
	readonly defaultSort?: { readonly measure: string; readonly direction: 'asc' | 'desc' };
	readonly entries: readonly LeaderboardEntry[];
}

/*
 * Administration: what organizers of a task (and admins) see and change. Unlike the public model
 * above, these types carry every setting a form edits, so a save sends back what was loaded.
 */

/** The editable settings of a task. Text a task does not set is an empty string. */
export interface TaskSettings {
	readonly id: TaskId;
	readonly name: string;
	/** Plain text. */
	readonly description: string;
	/** Website of the task or its event. Unchecked, so the form shows what is stored. */
	readonly website: string;
	/** Absent for a new task until the organizer is chosen. */
	readonly organizerId?: OrganizerId;
	readonly type: TaskType;
	readonly featured: boolean;
	/** Participants register their team before they submit. */
	readonly requireRegistration: boolean;
	/** Participants submit as a team (TIRA: group), not on their own. */
	readonly requireGroups: boolean;
	/** Only the teams in `allowedTeams` can register. */
	readonly restrictGroups: boolean;
	readonly allowedTeams: readonly string[];
	/** Example command shown to participants, e.g. `tira-run --input-directory $inputDataset …`. */
	readonly helpCommand: string;
	/** Explains the example command; plain text. */
	readonly helpText: string;
	/** Participants cannot upload runs with the TIRA client, only through the website. */
	readonly hideCliUpload: boolean;
	/** Software may ask for network access while it runs. */
	readonly allowNetworkAccessOnRequest: boolean;
	/** How IR tasks re-rank with ir_datasets; empty strings for other tasks. */
	readonly irReranking: {
		readonly image: string;
		readonly command: string;
		readonly resource: string;
	};
	/**
	 * Expert settings as JSON values (`undefined` if not set): the upload form, submission tabs,
	 * allowed host names, export metadata and export buttons. The form edits them as JSON text.
	 */
	readonly advanced: Readonly<Partial<Record<AdvancedTaskSetting, unknown>>>;
}

export const ADVANCED_TASK_SETTINGS = [
	'uploadFormFields',
	'submissionTabs',
	'allowedHostnames',
	'taskExportMetadata',
	'exportButtons'
] as const;
export type AdvancedTaskSetting = (typeof ADVANCED_TASK_SETTINGS)[number];

/** `training` data is usually public, `test` data confidential. Fixed once a dataset exists. */
export const DATASET_SPLITS = ['training', 'test'] as const;
export type DatasetSplit = (typeof DATASET_SPLITS)[number];

/** The evaluators TIRA runs without a sandbox, for the common kinds of tasks. */
export const TRUSTED_EVALUATORS = ['retrieval', 'classification', 'generation'] as const;
export type TrustedEvaluator = (typeof TRUSTED_EVALUATORS)[number];

/**
 * How runs on a dataset are evaluated:
 * - `none`: not yet; the organizers add an evaluator later.
 * - `trusted`: one of TIRA's evaluators with the chosen measures.
 * - `docker`: the organizers' own evaluator image, run in a sandbox.
 */
export type DatasetEvaluator =
	| { readonly kind: 'none' }
	| {
			readonly kind: 'trusted';
			readonly evaluator: TrustedEvaluator;
			readonly measures: readonly string[];
			/** JSON text with arguments for the classification evaluator; empty if none. */
			readonly additionalArgs: string;
	  }
	| { readonly kind: 'docker'; readonly image: string; readonly command: string };

/** The editable settings of a dataset. */
export interface DatasetSettings {
	readonly id: DatasetId;
	readonly name: string;
	readonly taskId: TaskId;
	readonly split: DatasetSplit;
	/** Plain text or simple HTML, as the backend stores it. */
	readonly description: string;
	/** Participants cannot see the inputs, nor the outputs of their software on them. */
	readonly confidential: boolean;
	/** Participants see the dataset on the task's page and can run their software on it. */
	readonly visibleToParticipants: boolean;
	/** The leaderboard of the dataset is public. */
	readonly leaderboardPublic: boolean;
	/** New runs are shown to their team at once, without a review. */
	readonly autoUnblindRuns: boolean;
	/** New evaluations are shown to their team at once, without a review. */
	readonly autoUnblindEvaluations: boolean;
	/** The file name participants upload runs as, e.g. `run.txt`. */
	readonly uploadName: string;
	/** Formats of the inputs and the truth (see TIRA's format checks), and their JSON configuration. */
	readonly format: readonly string[];
	readonly formatConfiguration: string;
	readonly truthFormat: readonly string[];
	readonly truthFormatConfiguration: string;
	/** The dataset in the `ir_datasets` catalog and its ChatNoir index; empty if none. */
	readonly irDatasetsId: string;
	readonly chatnoirId: string;
	/** Imports the data from `ir_datasets` with a Docker image; empty strings if not used. */
	readonly irDatasetsImport: {
		readonly image: string;
		readonly command: string;
		readonly truthCommand: string;
	};
	readonly evaluator: DatasetEvaluator;
	/**
	 * The Git repository the evaluator runs in, if it has one. Opaque; a save sends it back so the
	 * backend keeps the repository instead of creating a new one.
	 */
	readonly evaluatorRepositoryId?: string;
	/** Whether the backend holds data for the dataset. Absent if the source cannot tell. */
	readonly hasData?: boolean;
}

/** A dataset of a task as its organizers list it. */
export interface ManagedDataset {
	readonly id: DatasetId;
	readonly name: string;
	readonly split: DatasetSplit;
	readonly confidential: boolean;
	/** Absent if the source does not send it with the list. */
	readonly leaderboardPublic?: boolean;
}

/**
 * Where the data of a new dataset comes from. Files can also be uploaded once it exists
 * (`AdminService.uploadDatasetFile`), so `later` is always an option.
 */
export type DatasetSource =
	| { readonly kind: 'later' }
	| { readonly kind: 'zenodo'; readonly inputs: ZenodoFile; readonly truths: ZenodoFile };

/** A file on Zenodo. A ZIP is extracted (optionally one directory of it); other files are renamed. */
export interface ZenodoFile {
	/** A Zenodo download URL. */
	readonly url: string;
	/** For a ZIP: the directory inside it to use; empty for all of it. */
	readonly directory: string;
	/** For a single file: the name it gets, e.g. `inputs.jsonl`. */
	readonly renameTo: string;
}

/** A dataset with runs that wait for a review. */
export interface MissingReviews {
	readonly datasetId: DatasetId;
	readonly unreviewed: number;
	readonly submissions: number;
}

/** A team registered for a task, with how far its runs are reviewed. */
export interface RegisteredTeam {
	readonly team: TeamId;
	/** The team has a token for the TIRA client. */
	readonly hasToken: boolean;
	readonly reviewed: number;
	readonly unreviewed: number;
	readonly total: number;
	/** Page of the team; always an http(s) URL. */
	readonly url?: string;
}

/** How many Docker submissions a team has for a task. */
export interface TeamSoftware {
	readonly team: TeamId;
	readonly softwareCount: number;
	readonly deletedSoftwareCount: number;
	readonly url?: string;
}

/** On how many datasets one software of a team ran. */
export interface SoftwareExecution {
	readonly team: TeamId;
	readonly software: string;
	readonly softwareId: string;
	/** Datasets the software ran on at least once. */
	readonly datasets: number;
	/** All runs, counting repeated runs on the same dataset. */
	readonly runs: number;
	readonly url?: string;
}

/** A machine that runs submissions. */
export interface Worker {
	readonly name: string;
	/** In seconds. */
	readonly uptime?: number;
	readonly queues: readonly string[];
	/** Jobs it runs right now. */
	readonly runningJobs: number;
	/** Jobs it finished since it started. */
	readonly finishedJobs?: number;
}

/** A job that runs, or waits to run, a team's software on a dataset. */
export interface RunningJob {
	readonly id: string;
	readonly team: TeamId;
	readonly datasetId: DatasetId;
	/** `scheduled`: waiting for a worker. Absent if the source does not say. */
	readonly state?: 'scheduled' | 'running';
	/** ISO 8601 date and time. */
	readonly startedAt?: string;
	/** The last lines the software wrote, if the source sends them. */
	readonly output?: string;
}
