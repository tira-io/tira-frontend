/**
 * The data of a team's Submissions area on a task, shared by its pages through context: the
 * area's layout creates it for one task, team and viewer, the pages read, change and reload it.
 * The lists the section navigation counts load once the area opens; the rest when a page needs it.
 *
 * Only the viewer's own team is shown here; the backend checks every request again.
 */
import { createContext } from 'svelte';
// Not from `#lib/data/index.ts`: that loads the app's environment, which unit tests lack.
import type { RunService } from '#lib/data/run-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import type { SoftwareService } from '#lib/data/software-service.ts';
import type { Submitter } from '#lib/data/submission-service.ts';
import type { TeamRegistrationService } from '#lib/data/team-registration-service.ts';
import type {
	DockerEnvironment,
	ReRankingDataset,
	SoftwareKind,
	SubmissionChannel,
	TaskId,
	TeamDetails,
	TeamId,
	TeamJob,
	TeamSoftwareList,
	UploadGroupDetails
} from '#lib/data/model.ts';
import { DEFAULT_SUBMISSION_OPTIONS } from '#lib/data/submission-options.ts';
import { isSignedOut } from '../admin/failure.ts';
import { Resource } from '../admin/resource.svelte.ts';
import type { ResolvedPathname } from '$app/types';
import { teamHref, type TeamRoute } from './team-url.ts';

export interface TeamStateOptions {
	readonly taskId: TaskId;
	/** The signed-in user acting as one of their teams. */
	readonly submitter: Submitter;
	/** All teams of the user on the task, for links that keep the chosen team. */
	readonly teamIds?: readonly TeamId[];
	/** What the task accepts; everything by default. */
	readonly channels?: readonly SubmissionChannel[];
	/** Pass `getSoftwareService` from `#lib/data`. */
	readonly software: () => Promise<SoftwareService>;
	/** Pass `getRunService` from `#lib/data`. */
	readonly runs: () => Promise<RunService>;
	/** Pass `getTeamRegistrationService` from `#lib/data`; without it, the team has no registration page. */
	readonly registration?: () => Promise<TeamRegistrationService>;
	/** Called when the backend says the session has ended, e.g. to update the header. */
	readonly onsignedout?: () => void;
}

export class TeamState {
	readonly taskId: TaskId;
	readonly submitter: Submitter;
	readonly teamIds: readonly TeamId[];
	readonly #channels: readonly SubmissionChannel[];

	readonly docker: Resource<TeamSoftwareList>;
	readonly code: Resource<TeamSoftwareList>;
	readonly uploads: Resource<UploadGroupDetails[]>;
	readonly jobs: Resource<TeamJob[]>;
	/** Images in the team's registry; the credentials are loaded apart, on request. */
	readonly environment: Resource<DockerEnvironment>;
	readonly reRankingDatasets: Resource<ReRankingDataset[]>;
	/** What the team gave when it registered; `undefined` if the user has no registration of it. */
	readonly details: Resource<TeamDetails | undefined>;

	readonly #software: () => Promise<SoftwareService>;
	readonly #runs: () => Promise<RunService>;
	readonly #registration: TeamStateOptions['registration'];
	readonly #onfailure: (reason: unknown) => void;

	constructor({
		taskId,
		submitter,
		teamIds,
		channels = DEFAULT_SUBMISSION_OPTIONS.channels,
		software,
		runs,
		registration,
		onsignedout
	}: TeamStateOptions) {
		this.taskId = taskId;
		this.submitter = submitter;
		this.teamIds = teamIds ?? [submitter.teamId];
		this.#channels = channels;
		let softwareService: Promise<SoftwareService> | undefined;
		let runService: Promise<RunService> | undefined;
		// A failed creation is not kept, so the next call tries again.
		this.#software = () =>
			(softwareService ??= software().catch((reason: unknown) => {
				softwareService = undefined;
				throw reason;
			}));
		this.#runs = () =>
			(runService ??= runs().catch((reason: unknown) => {
				runService = undefined;
				throw reason;
			}));
		this.#onfailure = (reason) => {
			if (isSignedOut(reason)) onsignedout?.();
		};

		const resource = <T>(load: (service: SoftwareService) => Promise<T>) =>
			new Resource(async () => load(await this.#software()), this.#onfailure);
		const list = (kind: SoftwareKind) =>
			resource((service) => service.listSoftware(submitter, taskId, kind));

		this.docker = list('docker');
		this.code = list('code');
		this.uploads = resource((service) => service.listUploadGroups(submitter, taskId));
		this.jobs = resource((service) => service.listJobs(submitter, taskId));
		this.environment = resource((service) => service.getDockerEnvironment(submitter, taskId));
		this.#registration = registration;
		this.details = new Resource(async () => {
			if (!this.#registration) return undefined;
			try {
				return await (await this.#registration()).get(submitter.teamId);
			} catch (reason) {
				if (reason instanceof DataSourceError && reason.kind === 'not-found') return undefined;
				throw reason;
			}
		}, this.#onfailure);
		this.reRankingDatasets = resource((service) => service.listReRankingDatasets(taskId));
	}

	get team(): TeamId {
		return this.submitter.teamId;
	}

	/**
	 * Whether the task accepts new submissions of this kind. If not, the pages offer none, but still
	 * show what the team submitted before the organizers changed that.
	 */
	accepts(channel: SubmissionChannel): boolean {
		return this.#channels.includes(channel);
	}

	/**
	 * The path of `route` for this team, with further query parameters, e.g. the selected software.
	 * See `teamHref`.
	 */
	href(
		route: TeamRoute,
		query: Readonly<Record<string, string | undefined>> = {}
	): ResolvedPathname {
		return teamHref(route, this.taskId, this.team, query);
	}

	/** The software list of one kind. */
	softwareOf(kind: SoftwareKind): Resource<TeamSoftwareList> {
		return kind === 'docker' ? this.docker : this.code;
	}

	/**
	 * Runs an action of the software service, e.g. a save from a form. A rejection is passed on for
	 * the caller to show; an ended session is reported as well.
	 */
	act<T>(action: (service: SoftwareService, submitter: Submitter) => Promise<T>): Promise<T> {
		return this.#guard(async () => action(await this.#software(), this.submitter));
	}

	/** The run service, e.g. for the runs of a software (`TeamRunsPanel`). */
	runService(): Promise<RunService> {
		return this.#runs();
	}

	/** Loads what the section navigation counts. */
	/** Saves the registration and shows what is stored afterwards. */
	async updateDetails(changed: Omit<TeamDetails, 'id'>): Promise<void> {
		const service = await this.#registration?.();
		if (!service) return;
		await this.#guard(() => service.update(this.team, changed));
		await this.details.load();
	}

	loadOverview(): void {
		void this.details.ensure();
		void this.docker.ensure();
		void this.code.ensure();
		void this.uploads.ensure();
		void this.jobs.ensure();
	}

	async #guard<T>(action: () => Promise<T>): Promise<T> {
		try {
			return await action();
		} catch (reason) {
			this.#onfailure(reason);
			throw reason;
		}
	}
}

export const [getTeamState, setTeamState] = createContext<TeamState>();
