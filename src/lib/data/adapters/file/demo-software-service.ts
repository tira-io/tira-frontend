/**
 * `SoftwareService` for the file data source: nothing leaves the browser. It lets the software
 * pages of a team be developed and tried without a backend.
 *
 * Every team starts with what the data file says about it: its Docker systems on a task become
 * its Docker software, its upload systems its upload groups. A team without any gets a baseline
 * software and a default upload group, the same on every load. Changes are kept in memory until
 * the page reloads. The user is the `viewer` of the data file, signed in as long as the demo
 * session is, and acts for one of their teams or their default team, like on the real backend.
 */
import { slugify } from '../../../slug.ts';
import { DataSourceError } from '../../errors.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import type {
	ComputeResources,
	DockerImage,
	ImportableSubmission,
	ReRankingDataset,
	SoftwareRunRequest,
	Task,
	TeamJob,
	TeamSoftwareEntry,
	UploadGroupDetails
} from '../../model.ts';
import type { SoftwareService } from '../../software-service.ts';
import type { Submitter } from '../../submission-service.ts';
import { readSignedOut } from './demo-session-service.ts';
import { createdUploadGroups } from './demo-uploads.ts';
import type { Snapshot } from './snapshot.ts';

/** Fixed, so the demo looks the same on every load. */
const DEMO_TIME = '2025-01-01T12:00:00Z';
const DEMO_NEXT_REFRESH = '2025-01-01T12:01:00Z';
const DEMO_REGISTRY = 'registry.tira.io';

/** Like the backend's `ALL_POSSIBLE_RESOURCES`. */
const DEMO_RESOURCES: readonly ComputeResources[] = [
	{
		id: 'small-resources',
		label: 'Small (1 CPU Cores, 10GB of RAM)',
		cores: 1,
		ramGb: 10,
		gpus: 0
	},
	{
		id: 'medium-resources',
		label: 'Medium (2 CPU Cores, 20GB of RAM)',
		cores: 2,
		ramGb: 20,
		gpus: 0
	},
	{
		id: 'large-resources',
		label: 'Large (4 CPU Cores, 40GB of RAM)',
		cores: 4,
		ramGb: 40,
		gpus: 0
	},
	{
		id: 'small-resources-gpu',
		label: 'Small (1 CPU Cores, 10GB of RAM, 1 GPU)',
		cores: 1,
		ramGb: 10,
		gpus: 1
	}
];

/** What a team has on one task. */
interface TeamTaskState {
	software: TeamSoftwareEntry[];
	groups: UploadGroupDetails[];
	jobs: TeamJob[];
	/** For new IDs, which are unique per team and task. */
	created: number;
	/** How many groups of the submit wizard (`demo-uploads.ts`) are in `groups` already. */
	wizardGroups: number;
}

export function createDemoSoftwareService(snapshot: Snapshot): SoftwareService {
	const tasks = new Map(snapshot.tasks.map((task) => [task.id, task]));
	const states = new Map<string, TeamTaskState>();
	let jobs = 0;

	/** Fails like the backend does for a user who is not signed in or not in the team. */
	function assertTeam({ teamId }: Submitter): void {
		const viewer = snapshot.viewer;
		if (!viewer || readSignedOut()) {
			throw new DataSourceError('unauthorized', 'Demo: sign in to manage software');
		}
		if (!viewer.teams.includes(teamId) && teamId !== `${viewer.username}-default`) {
			throw new DataSourceError('forbidden', `Demo: you are not a member of the team ${teamId}`);
		}
	}

	function existingTask(taskId: string): Task {
		const task = tasks.get(taskId);
		if (!task) throw new DataSourceError('not-found', `Demo: the task ${taskId} does not exist`);
		return task;
	}

	/** The team's state on the task, seeded from the data file on first use. */
	function stateOf(submitter: Submitter, taskId: string): TeamTaskState {
		assertTeam(submitter);
		existingTask(taskId);
		const key = JSON.stringify([submitter.teamId, taskId]);
		let state = states.get(key);
		if (!state) states.set(key, (state = seed(snapshot, submitter.teamId, taskId)));
		const wizardGroups = createdUploadGroups(taskId, submitter.teamId);
		state.groups.push(
			...wizardGroups.slice(state.wizardGroups).map((group) => ({ ...group, imported: false }))
		);
		state.wizardGroups = wizardGroups.length;
		return state;
	}

	function newId(state: TeamTaskState, teamId: string, taskId: string, kind: string): string {
		state.created += 1;
		return `demo-${slugify(teamId)}-${slugify(taskId)}-${kind}-${state.created}`;
	}

	function findSoftware(state: TeamTaskState, softwareId: string): TeamSoftwareEntry {
		const software = state.software.find(({ id }) => id === softwareId);
		if (!software) {
			throw new DataSourceError('not-found', `Demo: the software ${softwareId} does not exist`);
		}
		return software;
	}

	function findGroup(state: TeamTaskState, groupId: string): UploadGroupDetails {
		const group = state.groups.find(({ id }) => id === groupId);
		if (!group) {
			throw new DataSourceError('not-found', `Demo: the upload group ${groupId} does not exist`);
		}
		return group;
	}

	function reRankingDatasets(task: Task): ReRankingDataset[] {
		if (task.type !== 'ir') return [];
		return snapshot.datasets
			.filter((dataset) => dataset.task.id === task.id)
			.map((dataset) => ({
				id: `${dataset.id}-bm25-top-100`,
				name: `${dataset.name}: BM25 top-100`,
				sourceDatasetId: dataset.id
			}));
	}

	return {
		async listSoftware(submitter, taskId, kind) {
			const state = stateOf(submitter, taskId);
			return {
				software: state.software.filter((software) => software.kind === kind),
				resources: DEMO_RESOURCES
			};
		},

		async getSoftware(submitter, taskId, softwareId) {
			return stateOf(submitter, taskId).software.find(({ id }) => id === softwareId);
		},

		async addDockerSoftware(submitter, taskId, software) {
			const state = stateOf(submitter, taskId);
			const image = software.image.trim();
			if (!image || !software.command.trim()) {
				throw new DataSourceError('invalid-data', 'Demo: a software needs an image and a command');
			}
			for (const inputId of software.inputSoftwareIds) {
				const known =
					state.software.some(({ id }) => id === inputId) ||
					state.groups.some(({ id }) => id === inputId);
				if (!known) {
					throw new DataSourceError('invalid-data', `Demo: there is no input ${inputId}`);
				}
			}
			const id = newId(state, submitter.teamId, taskId, 'software');
			const entry: TeamSoftwareEntry = {
				id,
				kind: 'docker',
				name: imageName(image),
				image,
				tiraImage: `${image}-tira-docker-software-id-${state.created}`,
				command: software.command,
				reRanker: false,
				reRankingInput: false,
				inputSoftwareIds: [...software.inputSoftwareIds],
				huggingFaceModels: (software.huggingFaceModels ?? [])
					.map((model) => model.trim())
					.filter(Boolean),
				environmentVariables: [],
				mounts: [],
				workflowConfiguration: {},
				imported: false
			};
			state.software.push(entry);
			return entry;
		},

		async updateSoftware(submitter, taskId, softwareId, details) {
			const state = stateOf(submitter, taskId);
			const software = findSoftware(state, softwareId);
			if (!details.name.trim()) {
				throw new DataSourceError('invalid-data', 'Demo: a software needs a name');
			}
			replace(state.software, software, {
				...software,
				name: details.name.trim(),
				description: details.description.trim() || undefined,
				paperUrl: httpUrlOrUndefined(details.paperUrl),
				reRanker: details.reRanker,
				reRankingInput: details.reRankingInput
			});
		},

		async deleteSoftware(submitter, taskId, softwareId) {
			const state = stateOf(submitter, taskId);
			const software = findSoftware(state, softwareId);
			state.software = state.software.filter((entry) => entry !== software);
		},

		async runSoftware(submitter, taskId, request) {
			const state = stateOf(submitter, taskId);
			const software = findSoftware(state, request.softwareId);
			checkRunInputs(software, request);
			if (!DEMO_RESOURCES.some(({ id }) => id === request.resources)) {
				throw new DataSourceError('invalid-data', `Demo: unknown resources ${request.resources}`);
			}
			// Like the old UI: a re-ranker runs on the source dataset of the re-ranking dataset, other
			// software ignores the choice.
			let datasetId = request.datasetId;
			const reRankingId = request.reRankingDatasetId?.trim();
			if (software.reRanker && reRankingId) {
				const reRanking = reRankingDatasets(existingTask(taskId)).find(
					({ id }) => id === reRankingId
				);
				if (!reRanking) {
					throw new DataSourceError(
						'not-found',
						`Demo: the task has no re-ranking dataset ${reRankingId}`
					);
				}
				datasetId = reRanking.sourceDatasetId ?? datasetId;
			}
			if (!snapshot.datasets.some(({ id, task }) => id === datasetId && task.id === taskId)) {
				throw new DataSourceError('invalid-data', `Demo: the task has no dataset ${datasetId}`);
			}
			jobs += 1;
			state.jobs.push({
				id: `demo-job-${jobs}`,
				softwareName: software.name,
				datasetId,
				state: 'scheduled'
			});
		},

		async getDockerEnvironment(submitter, taskId, options = {}) {
			const state = stateOf(submitter, taskId);
			const user = `tira-user-${slugify(submitter.teamId)}`;
			const pushed = state.software
				.map(({ image }) => image)
				.filter((image): image is string => image !== undefined);
			const images: DockerImage[] = [...new Set(pushed)].sort().map((name) => ({
				name,
				createdAt: DEMO_TIME,
				size: 1_288_490_188
			}));
			return {
				images,
				lastRefresh: options.refresh ? DEMO_NEXT_REFRESH : DEMO_TIME,
				nextRefresh: options.refresh ? undefined : DEMO_NEXT_REFRESH,
				help: `Demo: sign in to ${DEMO_REGISTRY} with the credentials above, then push your image to ${DEMO_REGISTRY}/${user}/<name>:<tag>.`,
				irTask: existingTask(taskId).type === 'ir'
			};
		},

		async getRegistryCredentials(submitter, taskId) {
			stateOf(submitter, taskId);
			const team = slugify(submitter.teamId);
			return { user: `tira-user-${team}`, password: `demo-registry-password-${team}` };
		},

		async listReRankingDatasets(taskId) {
			return reRankingDatasets(existingTask(taskId));
		},

		async listUploadGroups(submitter, taskId) {
			return [...stateOf(submitter, taskId).groups];
		},

		async getUploadGroup(submitter, taskId, groupId) {
			return stateOf(submitter, taskId).groups.find(({ id }) => id === groupId);
		},

		async updateUploadGroup(submitter, taskId, groupId, details) {
			const state = stateOf(submitter, taskId);
			const group = findGroup(state, groupId);
			replace(state.groups, group, {
				...group,
				name: details.name.trim(),
				description: details.description.trim() || undefined,
				paperUrl: httpUrlOrUndefined(details.paperUrl),
				metadata: details.metadata ?? group.metadata
			});
		},

		async deleteUploadGroup(submitter, taskId, groupId) {
			const state = stateOf(submitter, taskId);
			const group = findGroup(state, groupId);
			state.groups = state.groups.filter((entry) => entry !== group);
		},

		async listJobs(submitter, taskId) {
			return [...stateOf(submitter, taskId).jobs];
		},

		async stopJob(submitter, taskId, jobId) {
			const state = stateOf(submitter, taskId);
			if (!state.jobs.some(({ id }) => id === jobId)) {
				throw new DataSourceError('not-found', `Demo: the job ${jobId} does not run`);
			}
			state.jobs = state.jobs.filter(({ id }) => id !== jobId);
		},

		async listImportableSubmissions(submitter) {
			assertTeam(submitter);
			return snapshot.tasks.flatMap((task): ImportableSubmission[] => {
				const state = stateOf(submitter, task.id);
				return [
					...state.software
						.filter(({ imported }) => !imported)
						.map(({ id, name }) => ({ id, kind: 'docker' as const, name, taskId: task.id })),
					...state.groups
						.filter(({ imported }) => !imported)
						.map(({ id, name }) => ({ id, kind: 'upload' as const, name, taskId: task.id }))
				];
			});
		},

		async importSubmission(submitter, taskId, submission) {
			const target = stateOf(submitter, taskId);
			for (const task of snapshot.tasks) {
				const source = stateOf(submitter, task.id);
				if (submission.kind === 'docker') {
					const software = source.software.find(({ id }) => id === submission.id);
					if (software) {
						const id = newId(target, submitter.teamId, taskId, 'software');
						target.software.push({ ...software, id, imported: true });
						return;
					}
				} else {
					const group = source.groups.find(({ id }) => id === submission.id);
					if (group) {
						const id = newId(target, submitter.teamId, taskId, 'upload');
						target.groups.push({ ...group, id, imported: true });
						return;
					}
				}
			}
			throw new DataSourceError(
				'not-found',
				`Demo: the team has no ${submission.kind} submission ${submission.id}`
			);
		}
	};
}

/**
 * Code submissions on every task, to show what the server records about the code and what a team
 * sees while organizers review them: one in progress with runs waiting for review, one released
 * and valid, and one with a run reviewed as invalid (the runs are made up by `demo-run-service`).
 */
function demoCodeSubmissions(prefix: string): TeamSoftwareEntry[] {
	return [
		demoCodeSubmission(prefix, 1, 'code-baseline', false, {
			code: 'pending',
			execution: 'pending',
			comment: ''
		}),
		demoCodeSubmission(prefix, 2, 'code-approved', true, {
			code: 'approved',
			execution: 'approved',
			comment: 'Thank you, the software runs fine on all datasets.'
		}),
		demoCodeSubmission(prefix, 3, 'code-broken', false, {
			code: 'approved',
			execution: 'rejected',
			comment:
				'The run on the test dataset **crashed** with an out-of-memory error.\n\nPlease:\n\n- reduce the batch size\n- submit again with `tira-cli code-submission`\n\nSee the [documentation](https://docs.tira.io) for details.'
		})
	];
}

function demoCodeSubmission(
	prefix: string,
	number: number,
	name: string,
	releasedForUsers: boolean,
	humanReview: NonNullable<TeamSoftwareEntry['humanReview']>
): TeamSoftwareEntry {
	return {
		id: `${prefix}-code-${number}`,
		kind: 'code',
		name,
		description: 'Demo: software built from the Git repository of the team.',
		image: `${DEMO_REGISTRY}/demo/code-baseline:0.0.1`,
		command: '/run.sh $inputDataset $outputDir',
		reRanker: false,
		reRankingInput: false,
		inputSoftwareIds: [],
		huggingFaceModels: [],
		environmentVariables: [],
		mounts: [],
		workflowConfiguration: {},
		imported: false,
		codeUrl: 'https://github.com/tira-io/demo-baseline/tree/0123abc/docker',
		workdir: '/app',
		networkOnRequest: true,
		releasedForUsers,
		humanReview,
		tryRunMetadataUrl: 'https://api.tira.io/v1/anonymous/00000000-demo.zip',
		sourceCode: {
			branch: 'main',
			commit: '0123abc',
			remotes: [
				{
					name: 'origin',
					url: 'git@github.com:tira-io/demo-baseline.git',
					commitUrl: 'https://github.com/tira-io/demo-baseline/tree/0123abc'
				}
			]
		}
	};
}

/** The team's software and groups on a task, from the systems of the data file. */
function seed(snapshot: Snapshot, teamId: string, taskId: string): TeamTaskState {
	const prefix = `demo-${slugify(teamId)}-${slugify(taskId)}`;
	const systems = snapshot.systems.filter(
		({ system }) => system.team === teamId && system.taskIds.includes(taskId)
	);

	const software: TeamSoftwareEntry[] = systems
		.filter(({ system }) => system.kind === 'docker')
		.map(({ system, details }, index) => ({
			id: `${prefix}-software-${index + 1}`,
			kind: 'docker',
			name: system.name,
			description: details?.description,
			paperUrl: details?.paperUrl,
			image: details?.image,
			tiraImage: details?.image,
			publicImage: details?.image,
			command: details?.command,
			reRanker: details?.reRanker ?? false,
			reRankingInput: false,
			inputSoftwareIds: [],
			huggingFaceModels: [],
			environmentVariables: [],
			mounts: [],
			workflowConfiguration: {},
			imported: false
		}));
	if (software.length === 0) {
		const image = `${DEMO_REGISTRY}/tira-user-${slugify(teamId)}/baseline:0.0.1`;
		software.push({
			id: `${prefix}-software-1`,
			kind: 'docker',
			name: 'baseline',
			description: 'Demo: a baseline the team submitted earlier.',
			image,
			tiraImage: `${image}-tira-docker-software-id-1`,
			command: '/run.sh $inputDataset $outputDir',
			reRanker: false,
			reRankingInput: false,
			inputSoftwareIds: [],
			huggingFaceModels: [],
			environmentVariables: [],
			mounts: [],
			workflowConfiguration: {},
			imported: false
		});
	}
	software.push(...demoCodeSubmissions(prefix));

	const groups: UploadGroupDetails[] = systems
		.filter(({ system }) => system.kind === 'upload')
		.map(({ system }, index) => ({
			id: `${prefix}-upload-${index + 1}`,
			name: system.name,
			imported: false
		}));
	if (groups.length === 0) {
		groups.push({ id: `${prefix}-upload-1`, name: 'default upload', imported: false });
	}

	return {
		software,
		groups,
		jobs: [],
		created: Math.max(software.length, groups.length),
		wizardGroups: 0
	};
}

/** What the old run form refused: missing variables, uploads that are no ZIP, empty run IDs. */
function checkRunInputs(software: TeamSoftwareEntry, request: SoftwareRunRequest): void {
	for (const name of software.environmentVariables) {
		if (request.environment?.[name] === undefined) {
			throw new DataSourceError('invalid-data', `Demo: the software needs ${name}`);
		}
	}
	for (const [name, mount] of Object.entries(request.mounts ?? {})) {
		if (mount.kind === 'output-of' && !mount.runId.trim()) {
			throw new DataSourceError('invalid-data', `Demo: please provide a run ID for ${name}`);
		}
		const fileName = mount.kind === 'upload' && mount.file instanceof File ? mount.file.name : '';
		if (mount.kind === 'upload' && !fileName.toLowerCase().endsWith('.zip')) {
			throw new DataSourceError('invalid-data', `Demo: please select a .zip file for ${name}`);
		}
	}
}

/** `name` of `registry/org/name:tag`. */
function imageName(image: string): string {
	const last = image.split('/').at(-1) ?? image;
	return last.split(':')[0] || image;
}

function replace<T>(list: T[], old: T, value: T): void {
	list[list.indexOf(old)] = value;
}
