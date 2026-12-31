/**
 * `RunService` for the file data source: nothing leaves the browser. It lets the runs list, the
 * review dialog and the run actions be developed and tried without a backend.
 *
 * The runs of a team are made up from the data file the first time they are listed: one run per
 * dataset of the task (at most three), with the measures of the dataset's leaderboard and scores
 * derived from the IDs, so they are the same on every load. Runs uploaded with the submit wizard are
 * added to those of their group (`demo-uploads.ts`). Changes (reviews, publishing, blinding,
 * evaluations, deletions) are kept in memory until the page reloads. Run details and `ir_metadata`
 * are also available for the runs on the file's leaderboards, and organizers can inspect and
 * review them there (the leaderboard keeps showing the file's state). The runs to review are the
 * file's leaderboard runs not reviewed yet, in the file or in the demo (`demo-reviews.ts`).
 *
 * Who may do what follows the `viewer` of the file, signed in as long as the demo session is, and
 * these rules: a team sees, evaluates and deletes its
 * own runs; organizers of the task and admins also review, publish and blind them. Like on the
 * real backend, published runs and runs reviewed as valid cannot be deleted, a run gets at most six
 * evaluations, and the output of a blinded run on confidential data is hidden from its team.
 */
import { DataSourceError } from '../../errors.ts';
import type {
	Dataset,
	LeaderboardEntry,
	Measure,
	ReproductionCommand,
	RunDetails,
	RunId,
	ReviewState,
	RunReview,
	RunSelection,
	Task,
	TeamRun
} from '../../model.ts';
import type { RunService } from '../../run-service.ts';
import type { SignedInUser } from '../../session-service.ts';
import { assertConsistent } from '../legacy/legacy-run-service.ts';
import { recordReviewState, reviewStateOf } from './demo-reviews.ts';
import { readSignedOut } from './demo-session-service.ts';
import { createdUploadGroups, uploadedRuns } from './demo-uploads.ts';
import type { Snapshot } from './snapshot.ts';

/** Runs made up per software or upload group: one per dataset, at most this many. */
const RUNS_PER_SELECTION = 3;
/** The backend refuses another evaluation if more than five exist. */
const MAX_EVALUATIONS = 6;
/** The one `ir_metadata` document the demo runs of IR tasks have. */
export const DEMO_METADATA_NAME = 'ir-metadata.yml';
/** The upload group `all-uploads` starts with, before any group was listed. */
const DEFAULT_UPLOAD_GROUP = 'demo-uploads';
const DEMO_REVIEWER = 'demo-reviewer';
/** Run IDs are timestamps, made up from this day on. */
const FIRST_RUN = Date.UTC(2025, 0, 1);
const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;

const MEASURES_BY_TASK_TYPE: Record<Task['type'], readonly Measure[]> = {
	ir: [
		{ key: 'nDCG@10', label: 'nDCG@10', better: 'higher' },
		{ key: 'RR', label: 'RR', better: 'higher' }
	],
	standard: [
		{ key: 'accuracy', label: 'Accuracy', better: 'higher' },
		{ key: 'f1', label: 'F1', better: 'higher' }
	]
};

interface DemoRun {
	readonly taskId: string;
	readonly team: string;
	readonly dataset: Dataset;
	readonly runId: RunId;
	/** `software:<id>` or `upload-group:<id>`. */
	readonly selection: string;
	readonly approach: string;
	readonly submission: 'software' | 'upload';
	readonly measures: readonly Measure[];
	/** Names of the run's `ir_metadata` documents. */
	readonly metadataNames: readonly string[];
	readonly scores: Readonly<Record<string, number>>;
	review: RunReview;
	evaluations: RunId[];
}

/** A run of the store, or of a leaderboard in the file, which cannot be changed. */
type KnownRun =
	| { readonly kind: 'demo'; readonly run: DemoRun }
	| { readonly kind: 'leaderboard'; readonly entry: LeaderboardEntry; readonly dataset: Dataset };

export function createDemoRunService(snapshot: Snapshot): RunService {
	const tasks = new Map(snapshot.tasks.map((task) => [task.id, task]));
	const runs = new Map<RunId, DemoRun>();
	const seeded = new Set<string>();

	function viewer(): SignedInUser | undefined {
		return snapshot.viewer && !readSignedOut() ? snapshot.viewer : undefined;
	}

	function signedIn(): SignedInUser {
		const user = viewer();
		if (!user) throw new DataSourceError('unauthorized', 'Demo: sign in to see the runs of a team');
		return user;
	}

	function existingTask(taskId: string): Task {
		const task = tasks.get(taskId);
		if (!task) throw new DataSourceError('not-found', `Demo: the task ${taskId} does not exist`);
		return task;
	}

	function rolesOf(user: SignedInUser | undefined, taskId: string, team: string) {
		const organizerId = tasks.get(taskId)?.organizer?.id;
		const admin = user?.admin === true;
		const organizer = admin || (!!organizerId && !!user?.organizerOf.includes(organizerId));
		const member = !!user?.teams.includes(team);
		return { admin, organizer, member, any: organizer || member };
	}

	/** The run, bound to its team and dataset: a run of another team is not found. */
	function existingRun(ref: { team: string; runId: string; datasetId?: string }): DemoRun {
		const run = runs.get(ref.runId) ?? adoptLeaderboardRun(ref);
		if (!run || run.team !== ref.team || (ref.datasetId && run.dataset.id !== ref.datasetId)) {
			throw new DataSourceError('not-found', `Demo: the team ${ref.team} has no run ${ref.runId}`);
		}
		return run;
	}

	/**
	 * A run of the file's leaderboards, copied into the store the first time it is inspected or
	 * changed, so the review on the leaderboard can be tried in the demo. The leaderboard itself
	 * keeps showing the file's state.
	 */
	function adoptLeaderboardRun(ref: {
		team: string;
		runId: string;
		datasetId?: string;
	}): DemoRun | undefined {
		for (const dataset of snapshot.datasets) {
			if (ref.datasetId && dataset.id !== ref.datasetId) continue;
			const leaderboard = snapshot.leaderboards.get(dataset.id);
			const entry = leaderboard?.entries.find(
				(e) => e.team.id === ref.team && e.runId === ref.runId
			);
			if (!leaderboard || !entry) continue;
			const run: DemoRun = {
				taskId: dataset.task.id,
				team: ref.team,
				dataset,
				runId: entry.runId,
				selection: `leaderboard:${dataset.id}`,
				approach: entry.approach ?? 'software',
				submission: entry.submission,
				measures: leaderboard.measures,
				metadataNames: tasks.get(dataset.task.id)?.type === 'ir' ? [DEMO_METADATA_NAME] : [],
				scores: entry.scores,
				review: {
					...reviewOf({
						noErrors: entry.review !== 'invalid',
						outputError: entry.review === 'invalid',
						softwareError: false,
						comment: ''
					}),
					state: entry.review,
					published: entry.published,
					blinded: entry.blinded,
					reviewer: entry.review === 'unreviewed' ? undefined : DEMO_REVIEWER
				},
				evaluations: [evaluationId(entry.runId, 1)]
			};
			runs.set(run.runId, run);
			return run;
		}
		return undefined;
	}

	/** The run and the roles of the signed-in user on it; `forbidden` if they have none. */
	function access(ref: { team: string; runId: string; datasetId?: string }) {
		const user = signedIn();
		const run = existingRun(ref);
		const roles = rolesOf(user, run.taskId, run.team);
		if (!roles.any) {
			throw new DataSourceError(
				'forbidden',
				`Demo: ${user.username} is not in the team ${run.team}`
			);
		}
		return { run, roles, user };
	}

	function datasetsOf(taskId: string): Dataset[] {
		return snapshot.datasets
			.filter((dataset) => dataset.task.id === taskId)
			.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
			.slice(0, RUNS_PER_SELECTION);
	}

	function seed(task: Task, team: string, selection: string, approach: string, upload: boolean) {
		const key = `${task.id}\u0000${team}\u0000${selection}`;
		if (seeded.has(key)) return;
		seeded.add(key);
		// The first public dataset's run is reviewed and published, the next one not, and so on.
		let publicIndex = 0;
		for (const [index, dataset] of datasetsOf(task.id).entries()) {
			let state: ReviewState =
				dataset.visibility === 'public' && publicIndex++ % 2 === 0 ? 'valid' : 'unreviewed';
			// The code submissions of the demo tell different stories (see `demoCodeSubmissions`).
			if (selection.endsWith('-code-2')) state = 'valid';
			if (selection.endsWith('-code-3')) state = index === 0 ? 'invalid' : 'valid';
			const runId = uniqueRunId(`${key}\u0000${dataset.id}`);
			addRun({ task, team, dataset, runId, selection, approach, upload, state });
		}
	}

	/** A run with scores made up from its ID; reviewed and, if valid, published. */
	function addRun({
		task,
		team,
		dataset,
		runId,
		selection,
		approach,
		upload,
		state
	}: {
		task: Task;
		team: string;
		dataset: Dataset;
		runId: string;
		selection: string;
		approach: string;
		upload: boolean;
		state: ReviewState;
	}) {
		const measures = snapshot.leaderboards.get(dataset.id)?.measures.length
			? (snapshot.leaderboards.get(dataset.id)?.measures ?? [])
			: MEASURES_BY_TASK_TYPE[task.type];
		runs.set(runId, {
			taskId: task.id,
			team,
			dataset,
			runId,
			selection,
			approach,
			submission: upload ? 'upload' : 'software',
			measures,
			metadataNames: task.type === 'ir' ? [DEMO_METADATA_NAME] : [],
			scores: Object.fromEntries(
				measures.map(({ key: measure }) => [measure, score(`${runId}\u0000${measure}`)])
			),
			review: {
				...reviewOf({ noErrors: true, outputError: false, softwareError: false, comment: '' }),
				state,
				published: state === 'valid',
				blinded: dataset.visibility !== 'public',
				reviewer: state === 'unreviewed' ? undefined : DEMO_REVIEWER,
				reviewedAt: state === 'unreviewed' ? undefined : '2025-01-31T12:00:00Z'
			},
			evaluations: [evaluationId(runId, 1)]
		});
	}

	/** How many runs of the submit wizard were added, by task and team. */
	const added = new Map<string, number>();

	/** Adds the runs uploaded with the submit wizard since the last call. */
	function addUploads(task: Task, team: string) {
		const key = `${task.id}\u0000${team}`;
		const uploads = uploadedRuns(task.id, team);
		for (const [index, { groupId, datasetId }] of uploads.entries()) {
			if (index < (added.get(key) ?? 0)) continue;
			const dataset = snapshot.datasets.find(({ id }) => id === datasetId);
			if (!dataset) continue;
			const runId = uniqueRunId(`${key}\u0000upload\u0000${index}`);
			const selection = `upload-group:${groupId}`;
			addRun({
				task,
				team,
				dataset,
				runId,
				selection,
				approach: groupId,
				upload: true,
				state: 'unreviewed'
			});
		}
		added.set(key, uploads.length);
	}

	function uniqueRunId(key: string): RunId {
		let seconds = hash(key) % SECONDS_PER_YEAR;
		let runId = toRunId(seconds);
		while (runs.has(runId)) runId = toRunId(++seconds);
		return runId;
	}

	/** A run of the store or of the file's leaderboards of the task, as `getRunDetails` finds it. */
	function knownRun(taskId: string, team: string, runId: string): KnownRun | undefined {
		const run = runs.get(runId);
		if (run && run.team === team && run.taskId === taskId) return { kind: 'demo', run };
		for (const dataset of snapshot.datasets.filter((d) => d.task.id === taskId)) {
			const entry = snapshot.leaderboards
				.get(dataset.id)
				?.entries.find((e) => e.team.id === team && e.runId === runId);
			if (entry) return { kind: 'leaderboard', entry, dataset };
		}
		return undefined;
	}

	/** Whether the viewer may see the details of a run: public ones, or as team, organizer, admin. */
	function mayView(taskId: string, known: KnownRun): boolean {
		const { published, blinded, team } =
			known.kind === 'demo'
				? { ...known.run.review, team: known.run.team }
				: { ...known.entry, team: known.entry.team.id };
		return (published && !blinded) || rolesOf(viewer(), taskId, team).any;
	}

	function existingKnownRun(taskId: string, team: string, runId: string): KnownRun {
		const known = knownRun(taskId, team, runId);
		if (!known) {
			throw new DataSourceError('not-found', `Demo: the team ${team} has no run ${runId}`);
		}
		return known;
	}

	return {
		async listTeamRuns(taskId, team, selection) {
			const task = existingTask(taskId);
			const user = signedIn();
			const roles = rolesOf(user, taskId, team);
			if (!roles.any) {
				throw new DataSourceError('forbidden', `Demo: ${user.username} is not in the team ${team}`);
			}

			const wanted = selectionFilter(selection);
			if (selection.kind === 'all-uploads') {
				const hasUploads = [...runs.values()].some(
					(run) => run.taskId === taskId && run.team === team && run.submission === 'upload'
				);
				if (!hasUploads) {
					seed(task, team, `upload-group:${DEFAULT_UPLOAD_GROUP}`, 'Demo uploads', true);
				}
			} else if (selection.kind === 'software') {
				seed(task, team, wanted.key, selection.softwareId, false);
			} else if (!createdUploadGroups(taskId, team).some(({ id }) => id === selection.groupId)) {
				// A group of the submit wizard has the runs uploaded to it, and no made-up ones.
				seed(task, team, wanted.key, selection.groupId, true);
			}
			addUploads(task, team);

			const selected = [...runs.values()]
				.filter((run) => run.taskId === taskId && run.team === team && wanted.matches(run))
				.sort((a, b) => (a.runId < b.runId ? 1 : a.runId > b.runId ? -1 : 0));
			const measures = new Map<string, Measure>();
			for (const run of selected) {
				for (const measure of run.measures) {
					if (!measures.has(measure.key)) measures.set(measure.key, measure);
				}
			}
			return {
				measures: [...measures.values()],
				entries: selected.map((run) => toTeamRun(run, user, rolesOf(user, taskId, team)))
			};
		},

		async listEvaluations(ref) {
			return [...access(ref).run.evaluations];
		},

		async inspectRun(ref) {
			const { run, roles } = access(ref);
			const hidden = !roles.organizer && run.review.blinded && run.dataset.visibility !== 'public';
			const seconds = 5 + (hash(run.runId) % 600);
			return {
				review: run.review,
				files: hidden
					? []
					: ['output/', `output/${run.submission === 'upload' ? 'run.txt' : 'run.jsonl'}`],
				stdout: hidden ? undefined : `Demo: ${run.approach} processed ${run.dataset.id}.`,
				stderr: hidden ? undefined : 'No Stderr recorded',
				tiraLog: hidden || !roles.organizer ? undefined : `Demo: run ${run.runId} finished.`,
				runtime: { time: `${seconds}s`, cpu: `${50 + (seconds % 50)}%` }
			};
		},

		async listUnreviewedRuns(taskId, datasetId) {
			const user = signedIn();
			existingTask(taskId);
			if (!rolesOf(user, taskId, '').organizer) {
				throw new DataSourceError('forbidden', 'Demo: only organizers of the task review runs');
			}
			const dataset = snapshot.datasets.find((d) => d.id === datasetId && d.task.id === taskId);
			if (!dataset) {
				throw new DataSourceError(
					'not-found',
					`Demo: the task ${taskId} has no dataset ${datasetId}`
				);
			}
			return (snapshot.leaderboards.get(datasetId)?.entries ?? [])
				.map((entry) => ({ ...entry, review: reviewStateOf(datasetId, entry) }))
				.filter((entry) => entry.review === 'unreviewed');
		},

		async saveReview(ref, input) {
			const { run, roles, user } = access(ref);
			if (!roles.organizer) {
				throw new DataSourceError('forbidden', 'Demo: only organizers of the task review runs');
			}
			assertConsistent(input);
			run.review = {
				...reviewOf(input),
				published: run.review.published,
				blinded: run.review.blinded,
				reviewer: user.username,
				reviewedAt: new Date().toISOString()
			};
			recordReviewState(run.dataset.id, run.team, run.runId, run.review.state);
		},

		async setPublished(ref, published) {
			const { run, roles } = access(ref);
			if (!roles.organizer) {
				throw new DataSourceError('forbidden', 'Demo: only organizers of the task publish runs');
			}
			run.review = { ...run.review, published };
		},

		async setBlinded(ref, blinded) {
			const { run, roles } = access(ref);
			if (!roles.organizer) {
				throw new DataSourceError('forbidden', 'Demo: only organizers of the task blind runs');
			}
			run.review = { ...run.review, blinded };
		},

		async evaluateRun(ref) {
			const { run } = access(ref);
			if (run.evaluations.length >= MAX_EVALUATIONS) {
				throw new DataSourceError(
					'forbidden',
					`Demo: run ${run.runId} has more than five evaluations already`
				);
			}
			run.evaluations = [...run.evaluations, evaluationId(run.runId, run.evaluations.length + 1)];
		},

		async deleteRun(ref) {
			const { run } = access(ref);
			if (run.review.published || run.review.state === 'valid') {
				throw new DataSourceError(
					'forbidden',
					'Demo: published runs and runs reviewed as valid cannot be deleted'
				);
			}
			runs.delete(run.runId);
		},

		async getRunDetails(taskId, { team, runId }) {
			const task = existingTask(taskId);
			const known = existingKnownRun(taskId, team, runId);
			if (!mayView(taskId, known)) return undefined;
			const { approach, submission, datasetId } =
				known.kind === 'demo'
					? { ...known.run, datasetId: known.run.dataset.id }
					: {
							approach: known.entry.approach ?? 'software',
							submission: known.entry.submission,
							datasetId: known.dataset.id
						};
			return detailsOf(snapshot, task, team, approach, submission, datasetId);
		},

		async getRunMetadata(taskId, { team, runId }, name) {
			const task = existingTask(taskId);
			const known = existingKnownRun(taskId, team, runId);
			if (!mayView(taskId, known)) {
				throw new DataSourceError('forbidden', `Demo: the run ${runId} is not public`);
			}
			// Runs of the file's leaderboards have the one document every demo run of an IR task has.
			const names =
				known.kind === 'demo'
					? known.run.metadataNames
					: task.type === 'ir'
						? [DEMO_METADATA_NAME]
						: [];
			if (!names.includes(name)) return undefined;
			const seconds = 5 + (hash(runId) % 600);
			const fields = {
				method: { name: known.kind === 'demo' ? known.run.approach : known.entry.approach },
				platform: { hardware: { cpu: { model: 'Demo CPU', 'number of cores': 4 } } },
				'schema version': '0.1',
				resources: { runtime: { wallclock: `${seconds} s` } }
			};
			const raw = [
				'method:',
				`  name: ${String(fields.method.name)}`,
				'platform:',
				'  hardware:',
				'    cpu:',
				'      model: Demo CPU',
				'      number of cores: 4',
				'resources:',
				'  runtime:',
				`    wallclock: ${seconds} s`,
				"schema version: '0.1'",
				''
			].join('\n');
			return { fields, raw };
		},

		getComparisonUrl: () => undefined
	};
}

function selectionFilter(selection: RunSelection): {
	key: string;
	matches: (run: DemoRun) => boolean;
} {
	if (selection.kind === 'all-uploads') {
		return { key: 'all-uploads', matches: (run) => run.submission === 'upload' };
	}
	const key =
		selection.kind === 'software'
			? `software:${selection.softwareId}`
			: `upload-group:${selection.groupId}`;
	return { key, matches: (run) => run.selection === key };
}

function toTeamRun(
	run: DemoRun,
	user: SignedInUser,
	roles: { admin: boolean; organizer: boolean; member: boolean }
): TeamRun {
	const { published, blinded, state } = run.review;
	// Like the backend: scores of blinded runs on test data only for organizers, or once published.
	const showScores =
		roles.organizer ||
		published ||
		run.dataset.visibility === 'public' ||
		(roles.member && !blinded);
	return {
		id: `${run.team}:${run.runId}`,
		runId: run.runId,
		datasetId: run.dataset.id,
		team: { id: run.team, name: run.team },
		approach: run.approach,
		submission: run.submission,
		review: state,
		published,
		blinded,
		ownedByViewer: roles.admin || user.teams.includes(run.team),
		scores: showScores ? run.scores : {},
		links: {},
		reviewComment: run.review.comment.trim() ? run.review.comment : undefined,
		metadataNames: run.metadataNames
	};
}

/** The review as the backend stores a reviewer's input (E26). */
function reviewOf(input: {
	noErrors: boolean;
	outputError: boolean;
	softwareError: boolean;
	comment: string;
}): Omit<RunReview, 'published' | 'blinded'> {
	const hasErrors = input.outputError || input.softwareError;
	return {
		state: input.noErrors && !hasErrors ? 'valid' : 'invalid',
		noErrors: input.noErrors,
		missingOutput: false,
		extraneousOutput: false,
		invalidOutput: input.outputError,
		hasErrorOutput: input.outputError,
		otherErrors: input.softwareError,
		comment: input.comment
	};
}

function detailsOf(
	snapshot: Snapshot,
	task: Task,
	team: string,
	approach: string,
	submission: 'software' | 'upload',
	datasetId: string
): RunDetails {
	const details = snapshot.systems.find(
		({ system, details }) =>
			system.team === team && system.name === approach && details?.taskId === task.id
	)?.details;
	const commands: ReproductionCommand[] = [];
	if (submission === 'software') {
		const name = `${task.id}/${team}/${approach}`;
		commands.push(
			{
				id: 'tira-run-export',
				command: `tira-run --export-dataset ${task.id}/${datasetId} --output-directory tira-dataset`
			},
			{
				id: 'tira-run',
				command: `tira-run \\\n  --input-directory tira-dataset \\\n  --output-directory tira-output \\\n  --approach '${name}'`
			},
			{ id: 'python', command: `tira.run("${name}", "tira-dataset")` }
		);
		if (details?.image) {
			commands.push({
				id: 'docker',
				command: `docker run --rm -ti \\\n  -v \${PWD}/tira-dataset:/tira-data/input:ro \\\n  -v \${PWD}/tira-output:/tira-data/output:rw \\\n  --entrypoint sh \\\n  ${details.image} \\\n  -c '${details.command ?? ''}'`
			});
		}
	}
	return {
		description: details?.description,
		commands,
		bibtex:
			'@Comment {No bib entry specified for the run, please contact the team/organizers for clarification.}'
	};
}

const evaluationId = (runId: RunId, n: number) => `${runId}-evaluation-${n}`;

/** A score between 0.2 and 0.8, the same for the same key. */
function score(key: string): number {
	return Math.round(200 + (hash(key) % 600)) / 1000;
}

/** `YYYY-MM-DD-HH-MM-SS`, like TIRA's run IDs. */
function toRunId(secondsAfterFirstRun: number): RunId {
	return new Date(FIRST_RUN + secondsAfterFirstRun * 1000)
		.toISOString()
		.slice(0, 19)
		.replace(/[T:]/g, '-');
}

/** FNV-1a: a stable number for a string, so made-up data is the same on every load. */
function hash(text: string): number {
	let value = 0x811c9dc5;
	for (let index = 0; index < text.length; index += 1) {
		value ^= text.charCodeAt(index);
		value = Math.imul(value, 0x01000193);
	}
	return value >>> 0;
}
