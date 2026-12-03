/**
 * The data of a task's Admin area, shared by its pages through context: the admin layout creates
 * it, the pages read and reload it. The overviews load once the area opens, so the section
 * navigation can show what needs attention; the rest loads when its page opens.
 */
import { createContext } from 'svelte';
import type { AdminService } from '#lib/data/admin-service.ts';
import type {
	DatasetPart,
	ManagedDataset,
	MissingReviews,
	RegisteredTeam,
	RunningJob,
	SoftwareExecution,
	TaskId,
	TaskSettings,
	TeamSoftware,
	Worker
} from '#lib/data/model.ts';
import { isSignedOut } from './failure.ts';
import { Resource } from './resource.svelte.ts';

export interface AdminStateOptions {
	readonly taskId: TaskId;
	/** Pass `getAdminService` from `#lib/data`. */
	readonly service: () => Promise<AdminService>;
	/** Admins also see team software, executions and workers. */
	readonly platformAdmin: boolean;
	/** Called when the backend says the session has ended, e.g. to update the header. */
	readonly onsignedout?: () => void;
}

export class AdminState {
	readonly taskId: TaskId;
	readonly platformAdmin: boolean;

	readonly settings: Resource<TaskSettings>;
	readonly datasets: Resource<ManagedDataset[]>;
	readonly reviews: Resource<MissingReviews[]>;
	readonly teams: Resource<RegisteredTeam[]>;
	readonly teamSoftware: Resource<TeamSoftware[]>;
	readonly executions: Resource<SoftwareExecution[]>;
	readonly jobs: Resource<RunningJob[]>;
	readonly workers: Resource<Worker[]>;

	/** The service once it is created, for what needs no request (download links). */
	service: AdminService | undefined = $state.raw();

	readonly #loadService: () => Promise<AdminService>;

	constructor({ taskId, service, platformAdmin, onsignedout }: AdminStateOptions) {
		this.taskId = taskId;
		this.platformAdmin = platformAdmin;
		this.#loadService = async () => (this.service ??= await service());

		const onfailure = (reason: unknown) => {
			if (isSignedOut(reason)) onsignedout?.();
		};
		const resource = <T>(load: (service: AdminService) => Promise<T>) =>
			new Resource(async () => load(await this.#loadService()), onfailure);

		this.settings = resource((s) => s.getTaskSettings(taskId));
		this.datasets = resource((s) => s.listDatasets(taskId));
		this.reviews = resource((s) => s.listMissingReviews(taskId));
		this.teams = resource((s) => s.listRegisteredTeams(taskId));
		this.teamSoftware = resource((s) => s.listTeamSoftware(taskId));
		this.executions = resource((s) => s.listSoftwareExecutions(taskId));
		this.jobs = resource((s) => s.listRunningJobs(taskId));
		this.workers = resource((s) => s.listWorkers());
	}

	/** Runs an action of the service, e.g. a save from a form. */
	async act<T>(action: (service: AdminService) => Promise<T>): Promise<T> {
		return action(await this.#loadService());
	}

	/** Loads what the section navigation counts. */
	loadOverview(): void {
		void this.datasets.ensure();
		void this.reviews.ensure();
		void this.teams.ensure();
		void this.jobs.ensure();
	}

	/** Runs waiting for a review, over all datasets; `undefined` until known. */
	get unreviewedRuns(): number | undefined {
		return this.reviews.value?.reduce((sum, row) => sum + row.unreviewed, 0);
	}

	/** Where to download a dataset's inputs or truth; `undefined` until the service is ready. */
	downloadUrl(dataset: ManagedDataset, part: DatasetPart): string | undefined {
		return this.service?.getDatasetDownloadUrl(dataset, part);
	}
}

export const [getAdminState, setAdminState] = createContext<AdminState>();
