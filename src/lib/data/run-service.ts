import type {
	DatasetId,
	LeaderboardEntry,
	ReviewInput,
	RunDetails,
	RunId,
	RunInspection,
	RunMetadata,
	RunRef,
	RunSelection,
	TaskId,
	TeamId,
	TeamRuns
} from './model.ts';

/**
 * The runs of a team and their reviews: what a team sees of its runs, and what reviewers
 * (organizers of the task, admins) check and decide.
 *
 * Acts for the signed-in user; the backend decides what they may see (e.g. the output of a
 * blinded run on confidential data is hidden from its team). Every method rejects with a
 * `DataSourceError`: `unauthorized`, `forbidden` (e.g. organizers cannot blind runs in the legacy
 * backend, only admins can), `not-found`, …
 *
 * Implemented once per backend (legacy API, v1 API, demo), selected with `getRunService()`.
 */
export interface RunService {
	/** The runs of one software or upload group of a team, with their scores. */
	listTeamRuns(taskId: TaskId, team: TeamId, selection: RunSelection): Promise<TeamRuns>;

	/**
	 * Reviewers: the runs of a dataset of the task that wait for a review, of every team. Like the
	 * old frontend's review overview, which listed them below each dataset of the missing reviews.
	 */
	listUnreviewedRuns(taskId: TaskId, datasetId: DatasetId): Promise<readonly LeaderboardEntry[]>;

	/** IDs of the evaluation runs of a run, newest last. */
	listEvaluations(run: Pick<RunRef, 'team' | 'runId'>): Promise<RunId[]>;

	/** The review of a run and what the viewer may see of its output. */
	inspectRun(run: RunRef): Promise<RunInspection>;

	/** Reviewers: stores the review. */
	saveReview(run: RunRef, review: ReviewInput): Promise<void>;

	/**
	 * Admins: shows the run with its evaluations on the public leaderboard, or hides it. A run
	 * evaluated for the first time afterwards has to be published again.
	 */
	setPublished(run: RunRef, published: boolean): Promise<void>;

	/** Admins: hides the output and scores of the run from its team, or shows them. */
	setBlinded(run: RunRef, blinded: boolean): Promise<void>;

	/** Starts (another) evaluation of the run. */
	evaluateRun(run: RunRef): Promise<void>;

	/** Deletes the run and the runs that depend on it (e.g. its evaluations). Cannot be undone. */
	deleteRun(run: RunRef): Promise<void>;

	/** How to reproduce and cite the run; `undefined` if the viewer may not see it. */
	getRunDetails(
		taskId: TaskId,
		run: Pick<RunRef, 'team' | 'runId'>
	): Promise<RunDetails | undefined>;

	/** The `ir_metadata` document `name` of the run; `undefined` if it has none. */
	getRunMetadata(taskId: TaskId, run: RunRef, name: string): Promise<RunMetadata | undefined>;

	/**
	 * Where two runs of the task are compared side by side, top `depth` results. No request is made;
	 * `undefined` if the source has no comparison. Legacy: only admins can open it (DiffIR), so
	 * offer the link to admins only.
	 */
	getComparisonUrl(
		taskId: TaskId,
		runIds: readonly [RunId, RunId],
		depth?: number
	): string | undefined;
}
