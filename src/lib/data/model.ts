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

/** An automatic review of a software, which says if a human has to look at it. */
export interface SoftwareReview {
	readonly id: string;
	readonly title: string;
	readonly verdict: 'no_concerns' | 'needs_human_review';
	readonly comment: string;
	/** What the reviewer says about itself, e.g. the model; values as text. */
	readonly details: Readonly<Record<string, string>>;
	readonly reviewer: string;
	/** ISO timestamp; empty if the backend does not say. */
	readonly reviewedAt: string;
}

/** What a TIRA admin decided about the code and the execution of a software, and what the team is told. */
export interface HumanReview {
	readonly code: HumanReviewStatus;
	readonly execution: HumanReviewStatus;
	/** What the admin wrote to the team; empty if nothing. */
	readonly comment: string;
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
	/** What the organizers restricted or configured; absent if nothing (`submissionOptionsOf`). */
	readonly submissionOptions?: SubmissionOptions;
}

/** What participants can hand in; `models` are Hugging Face models their software uses. */
export const SUBMISSION_CHANNELS = ['code', 'docker', 'runs', 'models'] as const;
export type SubmissionChannel = (typeof SUBMISSION_CHANNELS)[number];

/**
 * How runs are uploaded on the website: into an upload group per approach (`grouped`), or each run
 * on its own, with a form that describes it (`described`).
 */
export const RUN_UPLOAD_MODES = ['grouped', 'described'] as const;
export type RunUploadMode = (typeof RUN_UPLOAD_MODES)[number];

/** How the organizers let participants submit to a task. */
export interface SubmissionOptions {
	/** The accepted kinds of submissions, in the order of `SUBMISSION_CHANNELS`. */
	readonly channels: readonly SubmissionChannel[];
	readonly runUpload: RunUploadMode;
	/** The form that describes a run; not empty if `runUpload` is `described`. */
	readonly runFields: readonly UploadField[];
	/** Runs are uploaded on the website only, not with the TIRA client. */
	readonly uploadOnWebsiteOnly: boolean;
}

export const UPLOAD_FIELD_TYPES = ['text', 'textarea', 'number', 'url', 'email', 'select'] as const;
export type UploadFieldType = (typeof UPLOAD_FIELD_TYPES)[number];

/** A field of the form that describes an uploaded run. */
export interface UploadField {
	/** The key of the answer in the metadata of the upload. */
	readonly name: string;
	readonly label: string;
	readonly type: UploadFieldType;
	/** The choices of a `select`; not empty there, absent otherwise. */
	readonly options?: readonly { readonly value: string; readonly label: string }[];
	readonly required: boolean;
	/** Limits for the length of an answer, in characters. */
	readonly minLength?: number;
	readonly maxLength?: number;
}

/**
 * Who can access a dataset's inputs. In TIRA, public datasets are usually the training data and
 * confidential datasets the test data, whose inputs only the evaluation sees. Only the organizers of
 * its task and admins know that a hidden dataset exists.
 */
export const DATASET_VISIBILITIES = ['public', 'confidential', 'hidden'] as const;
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
		/** Download of the run's evaluation results. */
		readonly results?: string;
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

/** A task that an admin deleted. It is hidden everywhere else, and an admin can restore it. */
export interface DeletedTask {
	/** The ID the task has while it is deleted (the original ID with a suffix). */
	readonly id: TaskId;
	readonly originalId: TaskId;
	readonly name: string;
	readonly organizerName: string;
	readonly datasetCount: number;
	readonly runCount: number;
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
	/** As the backend states it (legacy: `01.05. at 10:11:12`, v1: ISO 8601). */
	readonly startedAt?: string;
	/** The last lines the software wrote, if the source sends them. */
	readonly output?: string;
}

/*
 * Participation: what a team does on a task besides uploading runs (registration, Docker and code
 * submissions, its runs and their reviews), claiming anonymous uploads, and the TIREx catalog.
 * Like the administration types, these are read and changed for the signed-in user through the
 * services (`RegistrationService`, `SoftwareService`, `RunService`, `AnonymousSubmissionService`).
 */

/** What a team states when it registers for a task. Text it leaves empty is an empty string. */
export interface TeamRegistration {
	/** The team name the user wants; the backend turns it into the team ID (lower case, slug). */
	readonly teamName: string;
	readonly email: string;
	readonly affiliation: string;
	readonly country: string;
	/** E.g. `Student` or `Researcher`, as the registration form offers. */
	readonly employment: string;
	/** For whom the team participates, e.g. a course or a company. */
	readonly participation: string;
	/** The instructor of a course, if the team participates for one. */
	readonly instructorName: string;
	readonly instructorEmail: string;
	readonly questions: string;
	/** Usernames of further team members. */
	readonly members: readonly string[];
}

/** What a team gave when it registered, as the team's members can see and change it. */
export interface TeamDetails {
	/** The internal team name, which never changes. */
	readonly id: TeamId;
	/** The team name shown to others; the ID until the team chooses another. */
	readonly name: string;
	readonly email: string;
	readonly affiliation: string;
	readonly country: string;
	readonly employment: string;
	readonly participation: string;
	readonly instructorName: string;
	readonly instructorEmail: string;
	readonly questions: string;
	/** Further members, one per line. */
	readonly members: string;
}

/** What a registration created. */
export interface RegistrationResult {
	/** The team the user can submit as from now on. */
	readonly teamId: TeamId;
	/** The teams of the user for the task, after the registration. */
	readonly teamIds: readonly TeamId[];
	/** Link to invite further members; always an http(s) URL. */
	readonly inviteUrl?: string;
	/** Page of the team; always an http(s) URL. */
	readonly teamUrl?: string;
}

/** What the registration form of a task offers. */
export interface RegistrationOptions {
	/**
	 * Only the names in `suggestedTeamNames` can be registered (the organizers chose the teams).
	 * If that list is empty, registration is closed.
	 */
	readonly restricted: boolean;
	/** Team names the user can pick; with `restricted: false`, any other free name can be entered. */
	readonly suggestedTeamNames: readonly string[];
}

export type SoftwareId = string;
export type UploadGroupId = string;

/**
 * How a team submits software: a `docker` image it pushed, or `code` in a Git repository from
 * which a GitHub Action builds the image.
 */
export const SOFTWARE_KINDS = ['docker', 'code'] as const;
export type SoftwareKind = (typeof SOFTWARE_KINDS)[number];

/** What an organizer decided about one aspect of a code submission. */
export type HumanReviewStatus = 'pending' | 'approved' | 'rejected';

/** Software of a team that TIRA runs on the task's datasets. */
export interface TeamSoftwareEntry {
	readonly id: SoftwareId;
	readonly kind: SoftwareKind;
	readonly name: string;
	/** Plain text. */
	readonly description?: string;
	/** Paper describing the software; always an http(s) URL. */
	readonly paperUrl?: string;
	/** The image as the team pushed it. */
	readonly image?: string;
	/** The image TIRA runs (a copy in TIRA's registry). */
	readonly tiraImage?: string;
	/** The image published for everyone, once the software is public. */
	readonly publicImage?: string;
	/** The command the image runs, with placeholders like `$inputDataset` and `$outputDir`. */
	readonly command?: string;
	/** IR tasks: the software re-ranks the output of another software. */
	readonly reRanker: boolean;
	/** IR tasks: the output of the software can be the input of re-rankers. */
	readonly reRankingInput: boolean;
	/** IDs of software whose output this software reads (earlier stages of a pipeline). */
	readonly inputSoftwareIds: readonly SoftwareId[];
	/** Hugging Face models mounted into the container, e.g. `org/model`. */
	readonly huggingFaceModels: readonly string[];
	/** Names of environment variables whose values the team enters for each run. */
	readonly environmentVariables: readonly string[];
	/** Names of directories the team chooses the content of for each run (see `SoftwareMount`). */
	readonly mounts: readonly string[];
	/**
	 * Settings fixed when the software was submitted, for reproducibility (e.g. the GitHub
	 * workflow and commit of a code submission), by name. Empty if none.
	 */
	readonly workflowConfiguration: Readonly<Record<string, string>>;
	/** An automatic review found no concerns, or organizers approved it: users may run it. */
	readonly releasedForUsers?: boolean;
	/** The decisions of an organizer; absent if the source does not say. */
	readonly humanReview?: {
		readonly code: HumanReviewStatus;
		readonly execution: HumanReviewStatus;
		/** What the organizer wrote to the team; empty if nothing. */
		readonly comment: string;
	};
	/** The software was imported from another task. */
	readonly imported: boolean;
	/** Where the code of a code submission comes from, as recorded when it was built. */
	readonly sourceCode?: SoftwareSourceCode;
	/** Link to the code of a code submission (the directory or notebook at the built commit). */
	readonly codeUrl?: string;
	/** The working directory in the image. */
	readonly workdir?: string;
	/** The software may ask for network access when it runs. */
	readonly networkOnRequest?: boolean;
	/** ZIP with the metadata of the try-run that submitted it, to rebuild it. Sent to admins only. */
	readonly tryRunMetadataUrl?: string;
}

export interface SoftwareSourceCode {
	readonly branch?: string;
	readonly commit?: string;
	readonly remotes: readonly {
		readonly name: string;
		readonly url: string;
		readonly commitUrl?: string;
	}[];
}

/** Changes to the descriptive fields of a team's software or upload group. */
export interface SubmissionDetails {
	readonly name: string;
	readonly description: string;
	/** Empty if none. Unchecked, so the form shows what is stored. */
	readonly paperUrl: string;
}

export interface SoftwareDetailsUpdate extends SubmissionDetails {
	readonly reRanker: boolean;
	readonly reRankingInput: boolean;
}

/** A new Docker software: the image to run and its command. */
export interface NewDockerSoftware {
	readonly image: string;
	readonly command: string;
	/** Software whose output the new one reads; empty for none. */
	readonly inputSoftwareIds: readonly SoftwareId[];
	/** Hugging Face models to mount; each must have been made available before. */
	readonly huggingFaceModels?: readonly string[];
}

/** A group of uploaded runs with everything a team can see and change. */
export interface UploadGroupDetails {
	readonly id: UploadGroupId;
	readonly name: string;
	readonly description?: string;
	/** Always an http(s) URL. */
	readonly paperUrl?: string;
	/** Every uploaded file is renamed to this; absent if the organizers' naming applies. */
	readonly renameTo?: string;
	/** Answers to the task-specific upload form fields. */
	readonly metadata?: Readonly<Record<string, unknown>>;
	/** The group was imported from another task. */
	readonly imported: boolean;
}

/** How many resources TIRA gives a software while it runs. */
export interface ComputeResources {
	/** The key to request them with, e.g. `small-resources`. */
	readonly id: string;
	/** E.g. `Small (1 CPU Cores, 10GB of RAM)`. */
	readonly label: string;
	readonly cores?: number;
	/** In GB. */
	readonly ramGb?: number;
	readonly gpus?: number;
}

/** A Docker image in the team's registry. */
export interface DockerImage {
	/** The full name with tag, e.g. `registry.webis.de/…/team:latest`. */
	readonly name: string;
	/** ISO 8601 date and time of the upload, if the registry says. */
	readonly createdAt?: string;
	/** In bytes. */
	readonly size?: number;
}

/** What a team pushed to its registry. The credentials are loaded apart (`RegistryCredentials`). */
export interface DockerEnvironment {
	readonly images: readonly DockerImage[];
	/** ISO 8601 or as the backend states it; absent if unknown. */
	readonly lastRefresh?: string;
	readonly nextRefresh?: string;
	/** Help text of the organizers for Docker submissions; plain text or simple HTML. */
	readonly help?: string;
	/** The task is an IR task, so re-ranking options apply. */
	readonly irTask: boolean;
}

/**
 * The login of a team's registry, for `docker login`. A secret of the team: load it when the user
 * reveals it, never log it, and do not keep it longer than the page that shows it.
 */
export interface RegistryCredentials {
	readonly user: string;
	readonly password: string;
}

/** The software of a team on a task, with the resources it can request. */
export interface TeamSoftwareList {
	readonly software: readonly TeamSoftwareEntry[];
	readonly resources: readonly ComputeResources[];
}

/** A dataset whose runs re-rankers can take as input. */
export interface ReRankingDataset {
	/** The ID to pass when running a re-ranker. */
	readonly id: DatasetId;
	readonly name: string;
	/** The dataset the input runs were made on. */
	readonly sourceDatasetId?: DatasetId;
}

/**
 * What a directory of `TeamSoftwareEntry.mounts` contains in a run: nothing, a ZIP the team
 * uploads (extracted into it), or the output of another run.
 */
export type SoftwareMount =
	| { readonly kind: 'empty' }
	| { readonly kind: 'upload'; readonly file: Blob }
	| { readonly kind: 'output-of'; readonly runId: RunId };

/** What to run: software of the team on a dataset. */
export interface SoftwareRunRequest {
	readonly softwareId: SoftwareId;
	/** Ignored for re-rankers: they run on the dataset of `reRankingDatasetId` (`sourceDatasetId`). */
	readonly datasetId: DatasetId;
	/** `ComputeResources.id`. */
	readonly resources: string;
	/** For re-rankers: `ReRankingDataset.id` of the runs to re-rank. */
	readonly reRankingDatasetId?: DatasetId;
	/** Values of the software's `environmentVariables`; each one it declares must be given. */
	readonly environment?: Readonly<Record<string, string>>;
	/** Contents of the software's `mounts`, by name; a mount not given is empty. */
	readonly mounts?: Readonly<Record<string, SoftwareMount>>;
}

/** A job of the team that runs, or waits to run. */
export interface TeamJob {
	readonly id: string;
	readonly softwareName?: string;
	readonly datasetId?: DatasetId;
	/** `scheduled`: waiting for a worker. Absent if the source does not say. */
	readonly state?: 'scheduled' | 'running';
	/** As the backend states it (legacy: `01.05. at 10:11:12`, v1: ISO 8601). */
	readonly startedAt?: string;
	/** The last lines the software wrote, if the source sends them. */
	readonly output?: string;
}

/** A submission of the team in any task, which can be imported into another task. */
export interface ImportableSubmission {
	readonly id: string;
	readonly kind: 'docker' | 'upload';
	readonly name: string;
	readonly taskId: TaskId;
}

/** One run of a team, as its runs list shows it: a leaderboard entry and its dataset. */
export interface TeamRun extends LeaderboardEntry {
	readonly datasetId: DatasetId;
	/** What the reviewer wrote about the run; absent if nothing (or not visible to the viewer). */
	readonly reviewComment?: string;
	/** Names of the `ir_metadata` documents of the run, for `RunService.getRunMetadata`. */
	readonly metadataNames: readonly string[];
}

/** The runs of one software or upload group of a team, across datasets. */
export interface TeamRuns {
	readonly measures: readonly Measure[];
	readonly entries: readonly TeamRun[];
}

/** Whose runs to list: one software, one upload group, or all upload groups of a team. */
export type RunSelection =
	| { readonly kind: 'software'; readonly softwareId: SoftwareId }
	| { readonly kind: 'upload-group'; readonly groupId: UploadGroupId }
	| { readonly kind: 'all-uploads' };

/** Identifies a run of a team on a dataset. */
export interface RunRef {
	readonly team: TeamId;
	readonly datasetId: DatasetId;
	readonly runId: RunId;
}

/** What a reviewer found about a run. Flags not set are `false`. */
export interface RunReview {
	readonly state: ReviewState;
	readonly noErrors: boolean;
	readonly missingOutput: boolean;
	readonly extraneousOutput: boolean;
	readonly invalidOutput: boolean;
	readonly hasErrorOutput: boolean;
	readonly otherErrors: boolean;
	/** Plain text; empty if none. */
	readonly comment: string;
	readonly published: boolean;
	readonly blinded: boolean;
	readonly reviewer?: string;
	/** As the backend states it. */
	readonly reviewedAt?: string;
}

/** What a reviewer enters. */
export interface ReviewInput {
	readonly noErrors: boolean;
	readonly outputError: boolean;
	readonly softwareError: boolean;
	readonly comment: string;
}

/**
 * A run as a reviewer or its team inspects it. Output the viewer may not see (e.g. of a blinded
 * run on confidential data) is `undefined`, not an empty string.
 */
export interface RunInspection {
	readonly review: RunReview;
	/**
	 * The files the run wrote, one line each, as the backend lists them (legacy: lines of a tree
	 * view, e.g. `├── run.txt`). Empty if hidden.
	 */
	readonly files: readonly string[];
	readonly stdout?: string;
	readonly stderr?: string;
	readonly tiraLog?: string;
	/** Runtime facts as the backend reports them, e.g. `{ "elapsed time": "12s" }`. */
	readonly runtime: Readonly<Record<string, string>>;
}

/** A command to reproduce a run, e.g. with the TIRA CLI, Docker or Python. */
export interface ReproductionCommand {
	/** E.g. `tira-run`, `docker`, `python`. */
	readonly id: string;
	readonly command: string;
}

/** How a run was made and how to reproduce and cite it. */
export interface RunDetails {
	/** Plain text. */
	readonly description?: string;
	readonly commands: readonly ReproductionCommand[];
	readonly bibtex?: string;
}

/** The `ir_metadata` of a run (or an anonymous upload): parsed, and the text as uploaded. */
export interface RunMetadata {
	readonly fields: Readonly<Record<string, unknown>>;
	readonly raw: string;
}

/** A run file uploaded without signing in, which a team can claim (by its secret ID). */
export interface AnonymousSubmission {
	/** The secret ID; whoever knows it can claim the upload. */
	readonly id: string;
	readonly datasetId: DatasetId;
	/** As the backend states it. */
	readonly createdAt: string;
	/** Names of the `ir_metadata` documents that can be loaded. */
	readonly metadataNames: readonly string[];
	readonly hasNotebook: boolean;
	/** Repository of the code that produced the run; always an http(s) URL. */
	readonly gitRepository?: string;
}

/** Where a claimed upload goes: into an existing upload group, or a new one. */
export type ClaimTarget =
	| { readonly kind: 'existing-group'; readonly groupId: UploadGroupId }
	| ({ readonly kind: 'new-group' } & SubmissionDetails);

/** A component of the TIREx catalog (IR datasets, document/query processing, retrieval, …). */
export interface IrComponent {
	/** Unique in the catalog. */
	readonly id: string;
	readonly name: string;
	/** The section of the catalog it is listed in, e.g. `retrieval` or `dataset`. */
	readonly type: string;
	/** What kind of resource it is, e.g. `TIREx` (runs in TIREx), `Tutorial` or `Code`. */
	readonly tags: readonly string[];
	/** What a retrieval component optimizes for, e.g. `Precision` or `Recall`. */
	readonly focus: readonly string[];
	/** Plain text. */
	readonly description?: string;
	/** The TIRA submission that implements it; a code snippet can be generated for it. */
	readonly tirexSubmissionId?: string;
	readonly irDatasetsId?: string;
	/** Further reading, e.g. the paper or the repository; always http(s) URLs. */
	readonly links: readonly { readonly label: string; readonly url: string }[];
	readonly children: readonly IrComponent[];
}
