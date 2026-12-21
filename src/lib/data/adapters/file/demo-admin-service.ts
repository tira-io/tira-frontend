/**
 * `AdminService` for the file data source: nothing leaves the browser. It lets the Admin area be
 * developed and tried without a backend.
 *
 * Settings start from the data file and changes are kept in memory until the page reloads; they
 * show in the Admin area, not on the public pages, which read the file. The counts, teams and jobs
 * are made up from the file's systems, the same on every load; the missing reviews are the runs of
 * the file's leaderboards that are not reviewed yet, in the file or in the demo (`demo-reviews.ts`). Which tasks the demo user manages
 * follows from the `viewer` of the file (`admin`, `organizerOf`), like on the real backend.
 */
import { slugify } from '../../../slug.ts';
import type { AdminService } from '../../admin-service.ts';
import { DataSourceError } from '../../errors.ts';
import type {
	Dataset,
	DatasetSettings,
	DatasetSplit,
	ManagedDataset,
	RunningJob,
	Task,
	TaskSettings,
	Worker
} from '../../model.ts';
import { reviewStateOf } from './demo-reviews.ts';
import { readSignedOut } from './demo-session-service.ts';
import type { Snapshot } from './snapshot.ts';

/** The date part of new dataset IDs, like the backend's. */
const DEMO_DATE = '20250101';

export function createDemoAdminService(snapshot: Snapshot): AdminService {
	const tasks = new Map(snapshot.tasks.map((task) => [task.id, initialTaskSettings(task)]));
	const datasets = new Map(
		snapshot.datasets.map((dataset) => [dataset.id, initialDatasetSettings(dataset)])
	);
	const deletedDatasetIds = new Set<string>();

	/** Fails like the backend does for a user who is not signed in. */
	async function assertSignedIn(): Promise<void> {
		if (!snapshot.viewer || readSignedOut()) {
			throw new DataSourceError('unauthorized', 'Demo: sign in to manage tasks');
		}
	}

	function existingTask(id: string): TaskSettings {
		const task = tasks.get(id);
		if (!task) throw new DataSourceError('not-found', `Demo: the task ${id} does not exist`);
		return task;
	}

	function existingDataset(id: string): DatasetSettings {
		const dataset = datasets.get(id);
		if (!dataset || deletedDatasetIds.has(id)) {
			throw new DataSourceError('not-found', `Demo: the dataset ${id} does not exist`);
		}
		return dataset;
	}

	function checkTask(settings: TaskSettings): void {
		if (!settings.name.trim()) {
			throw new DataSourceError('invalid-data', 'Demo: a task needs a name');
		}
		if (!settings.id.trim()) throw new DataSourceError('invalid-data', 'Demo: a task needs an ID');
	}

	function checkDataset(settings: DatasetSettings): void {
		if (!settings.name.trim()) {
			throw new DataSourceError('invalid-data', 'Demo: a dataset needs a name');
		}
	}

	/** Teams of the task: the teams of systems submitted to it, at least a few. */
	function teamsOf(taskId: string): string[] {
		const teams = new Set(
			snapshot.systems
				.filter(({ system }) => system.taskIds.includes(taskId))
				.map(({ system }) => system.team)
		);
		for (const fallback of ['demo-team', 'webis-baselines', 'tira-team']) {
			if (teams.size >= 3) break;
			teams.add(fallback);
		}
		return [...teams].sort();
	}

	function datasetsOf(taskId: string): DatasetSettings[] {
		return [...datasets.values()].filter(
			(dataset) => dataset.taskId === taskId && !deletedDatasetIds.has(dataset.id)
		);
	}

	return {
		async getTaskSettings(taskId) {
			await assertSignedIn();
			return existingTask(taskId);
		},

		async createTask(organizerId, settings) {
			await assertSignedIn();
			checkTask(settings);
			if (tasks.has(settings.id)) {
				throw new DataSourceError(
					'server',
					`Demo: a task with the ID ${settings.id} exists already`
				);
			}
			tasks.set(settings.id, { ...settings, organizerId });
			return settings.id;
		},

		async updateTask(settings) {
			await assertSignedIn();
			checkTask(settings);
			existingTask(settings.id);
			tasks.set(settings.id, settings);
		},

		async listDatasets(taskId) {
			await assertSignedIn();
			return datasetsOf(taskId).map((dataset): ManagedDataset => ({
				id: dataset.id,
				name: dataset.name,
				split: dataset.split,
				confidential: dataset.confidential,
				leaderboardPublic: dataset.leaderboardPublic
			}));
		},

		async getDatasetSettings(datasetId) {
			await assertSignedIn();
			return existingDataset(datasetId);
		},

		async createDataset(taskId, settings) {
			await assertSignedIn();
			checkDataset(settings);
			const prefix = settings.id || slugify(settings.name);
			let id = `${prefix}-${DEMO_DATE}-${settings.split}`;
			for (let n = 0; datasets.has(id); n += 1) {
				id = `${prefix}-${DEMO_DATE}_${n}-${settings.split}`;
			}
			datasets.set(id, { ...settings, id, taskId, hasData: false });
			return id;
		},

		async updateDataset(settings) {
			await assertSignedIn();
			existingDataset(settings.id);
			checkDataset(settings);
			datasets.set(settings.id, settings);
		},

		async uploadDatasetFile(_taskId, datasetId, _part, file) {
			await assertSignedIn();
			const dataset = existingDataset(datasetId);
			if (file.size === 0) throw new DataSourceError('invalid-data', 'Demo: the file is empty');
			datasets.set(datasetId, { ...dataset, hasData: true });
		},

		async deleteDataset(datasetId) {
			await assertSignedIn();
			existingDataset(datasetId);
			deletedDatasetIds.add(datasetId);
		},

		getDatasetDownloadUrl: ({ id }, part) => `#demo-download-${part}-${id}`,

		async listMissingReviews(taskId) {
			await assertSignedIn();
			return datasetsOf(taskId)
				.map((dataset) => {
					const entries = snapshot.leaderboards.get(dataset.id)?.entries ?? [];
					return {
						datasetId: dataset.id,
						unreviewed: entries.filter((entry) => reviewStateOf(dataset.id, entry) === 'unreviewed')
							.length,
						submissions: entries.length
					};
				})
				.filter((row) => row.unreviewed > 0);
		},

		async listRegisteredTeams(taskId) {
			await assertSignedIn();
			return teamsOf(taskId).map((team) => {
				const total = hash(team + taskId) % 12;
				const unreviewed = Math.min(total, hash(team) % 3);
				return {
					team,
					hasToken: hash(team) % 4 !== 0,
					reviewed: total - unreviewed,
					unreviewed,
					total
				};
			});
		},

		async listTeamSoftware(taskId) {
			await assertSignedIn();
			return teamsOf(taskId).map((team) => ({
				team,
				softwareCount: 1 + (hash(team) % 5),
				deletedSoftwareCount: hash(team + 'deleted') % 3
			}));
		},

		async listSoftwareExecutions(taskId) {
			await assertSignedIn();
			const datasetCount = Math.max(1, datasetsOf(taskId).length);
			return teamsOf(taskId).flatMap((team) =>
				Array.from({ length: 1 + (hash(team) % 2) }, (_, index) => {
					const datasetsRun = 1 + (hash(team + index) % datasetCount);
					return {
						team,
						software: `${team}-software-${index + 1}`,
						softwareId: String(1000 + (hash(team + index) % 9000)),
						datasets: datasetsRun,
						runs: datasetsRun + (hash(team) % 3)
					};
				})
			);
		},

		async listRunningJobs(taskId) {
			await assertSignedIn();
			const [dataset] = datasetsOf(taskId);
			if (!dataset) return [];
			return teamsOf(taskId)
				.slice(0, 2)
				.map((team, index): RunningJob => ({
					id: `demo-job-${hash(team + taskId)
						.toString(16)
						.padStart(8, '0')}`,
					team,
					datasetId: dataset.id,
					state: index === 0 ? 'running' : 'scheduled',
					startedAt: index === 0 ? new Date(Date.now() - 12 * 60_000).toISOString() : undefined,
					output: index === 0 ? 'Loading the inputs…\nProcessed 1200 of 5000 documents' : undefined
				}));
		},

		async listWorkers() {
			await assertSignedIn();
			return [
				{
					name: 'celery@worker-gpu-1',
					uptime: 86_400 * 3 + 3600,
					queues: ['gpu', 'default'],
					runningJobs: 1,
					finishedJobs: 412
				},
				{
					name: 'celery@worker-cpu-1',
					uptime: 7200,
					queues: ['default'],
					runningJobs: 0,
					finishedJobs: 38
				}
			] satisfies Worker[];
		}
	};
}

function initialTaskSettings(task: Task): TaskSettings {
	return {
		id: task.id,
		name: task.name,
		description: task.description,
		website: task.website ?? '',
		organizerId: task.organizer?.id,
		type: task.type,
		featured: task.featured,
		requireRegistration: true,
		requireGroups: false,
		restrictGroups: false,
		allowedTeams: [],
		helpCommand: 'mySoftware -c $inputDataset/input.jsonl -o $outputDir/predictions.jsonl',
		helpText: '',
		hideCliUpload: false,
		allowNetworkAccessOnRequest: false,
		irReranking: { image: '', command: '', resource: '' },
		advanced: {}
	};
}

function initialDatasetSettings(dataset: Dataset): DatasetSettings {
	const split = splitOf(dataset.id);
	const isTraining = split === 'training';
	return {
		id: dataset.id,
		name: dataset.name,
		taskId: dataset.task.id,
		split,
		description:
			dataset.description
				?.map((paragraph) => paragraph.map((span) => span.text).join(''))
				.join('\n\n') ?? '',
		confidential: dataset.visibility === 'confidential',
		visibleToParticipants: true,
		leaderboardPublic: isTraining,
		autoUnblindRuns: isTraining,
		autoUnblindEvaluations: isTraining,
		uploadName: 'predictions.jsonl',
		format: [],
		formatConfiguration: '',
		truthFormat: [],
		truthFormatConfiguration: '',
		irDatasetsId: dataset.irDatasetsIds[0] ?? '',
		chatnoirId: dataset.chatnoirIndex ?? '',
		irDatasetsImport: { image: '', command: '', truthCommand: '' },
		evaluator: { kind: 'none' },
		hasData: (dataset.files?.length ?? 0) > 0 || dataset.downloads.length > 0
	};
}

/** Like the backend, a dataset's split is the end of its ID (`…-training`, `…-test`). */
function splitOf(id: string): DatasetSplit {
	return id.endsWith('-training') ? 'training' : 'test';
}

/** A small, stable number from a string, so made-up counts are the same on every load. */
function hash(text: string): number {
	let value = 0;
	for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
	return value;
}
