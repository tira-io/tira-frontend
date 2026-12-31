/**
 * `SoftwareService` for the current TIRA API.
 *
 * Quirks handled here, besides those of `write-client.ts` (405 = forbidden, login page =
 * unauthorized, `status: 1` in an HTTP 200 envelope = failure):
 * - E10 with `?force-refresh=true` also recreates the team's repository and registry token. It is
 *   never sent: a refresh of the image list uses E11, which only refreshes the cache.
 * - E10 and E11 answer `docker: false` for tasks without the Docker pipeline (not featured).
 * - E10 and E11 return the registry credentials with the images (audit S1). `getDockerEnvironment`
 *   drops them; `getRegistryCredentials` reads them from E10. The password is also part of the
 *   help text (`docker login -u … -p …`); it is masked there.
 * - E13 lists only ID and name of a software; the details come from E38, one request each
 *   (limitation: one extra request per software). Imported (cloned) submissions are in the E13
 *   lists with an extra `type` key.
 * - IDs are JSON numbers. An upload input of a software is `upload-<id>`, as E34 expects it. Only
 *   the first input has an ID (further ones are names in `previous_stages`), so
 *   `inputSoftwareIds` has at most one entry (limitation).
 * - E38 has no task in its path and does not check the team (audit S2): a software of another team
 *   counts as not found. An unknown ID is HTTP 500, so `getSoftware` resolves `undefined` only when
 *   the team's E13 lists confirm that the ID is not there. E38 does not say whether a software was
 *   imported into this task, so `imported` means "submitted to another task", and it also returns
 *   deleted software (limitations).
 * - E38's `workflow_configuration` and `mount_config` may be JSON text; the key
 *   `workflow_configuration` inside the former is not a setting (as in `ExistingDockerSubmission.vue`).
 * - E39 (run) mirrors `ExistingDockerSubmission.vue`: the software is loaded with E38 first, and
 *   `forward_environment_variable`, `mount_config` and the `mount_config_upload_<name>` ZIPs are
 *   only sent for what the software declares. For a re-ranker, the path dataset is the
 *   `original_dataset_id` of the re-ranking dataset in E14; other software runs with `none`.
 * - E35 (delete software) is a `GET` and answers 202, or 500 when the software has reviewed runs
 *   or does not exist.
 * - E36, E37 and E39 enforce CSRF (the old frontend breaks E36/E37, audit M4).
 * - E37 replaces the stored upload metadata with NULL when `upload_metadata` is missing, and it
 *   silently succeeds for unknown groups and imported ones (it filters by the task in the path).
 *   So the group is loaded with E47 first: unknown groups are rejected, imported ones too, and the
 *   stored metadata is sent back when the caller leaves it out. E45 (delete group) has the same
 *   silent no-ops and reports its own failures as `status: 0` with a "Failed…" message.
 * - E47 reports errors as `status: "1"`; "does not exist" means the group is unknown.
 * - E12 lists the jobs as the backend stored them (`execution`, `job_config`, placeholder names
 *   like `software...`), possibly as JSON text. E40 stops any job by its UUID (audit S2), so the
 *   job is first looked up among the team's jobs.
 * - E42 and E43 report errors as `{ status: 1 }` without a message.
 * - E35, E40, E43 and E45 change state with a `GET`. They are only sent on explicit demand and
 *   never retried.
 */
import { DataSourceError } from '../../errors.ts';
import { buildUrl, expandPath, type ApiOptions, type JsonResponse } from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { skipInvalid } from '../../internal/skip-invalid.ts';
import type {
	ComputeResources,
	DockerEnvironment,
	DockerImage,
	HumanReviewStatus,
	ImportableSubmission,
	ReRankingDataset,
	SoftwareKind,
	SoftwareMount,
	SoftwareRunRequest,
	TeamJob,
	TeamSoftwareEntry,
	UploadGroupDetails
} from '../../model.ts';
import type { SoftwareService } from '../../software-service.ts';
import { decodeEnvelope, type LegacyEnvelope } from './envelope.ts';
import { idOf } from './ids.ts';
import { createLegacyWriteClient } from './write-client.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_SOFTWARE_ENDPOINTS = {
	/** E10; never with `?force-refresh=true`, which recreates the team's repository and token. */
	team: '/api/task/{task_id}/user/{user_id}',
	/** E11 */ refreshImages: '/api/task/{task_id}/user/{user_id}/refresh-docker-images',
	/** E12 */ runningSoftware:
		'/api/task/{task_id}/user/{user_id}/software/running/{force_cache_refresh}',
	/** E13 */ submissions: '/api/submissions-for-task/{task_id}/{user_id}/{submission_type}',
	/** E14 */ reRankingDatasets: '/api/re-ranking-datasets/{task_id}',
	/** E34 */ addDocker: '/task/{task_id}/vm/{vm_id}/add_software/docker',
	/** E35 */ deleteDocker: '/task/{task_id}/vm/{vm_id}/delete_software/docker/{docker_software_id}',
	/** E36 */ saveDocker: '/task/{task_id}/vm/{vm_id}/save_software/docker/{docker_software_id}',
	/** E37 */ saveUploadGroup: '/task/{task_id}/vm/{vm_id}/save_software/upload/{upload_id}',
	/** E38 */ dockerDetails: '/api/docker-softwares-details/{vm_id}/{docker_software_id}',
	/** E39 */ runDocker:
		'/grpc/{task_id}/{vm_id}/run_execute/docker/{dataset_id}/{docker_software_id}/{docker_resources}/{rerank_dataset}',
	/** E40 */ stopJob: '/grpc/{task_id}/{user_id}/stop_docker_software/{run_id}',
	/** E42 */ submissionsOfTeam: '/api/submissions-of-user/{vm_id}',
	/** E43 */ importSubmission: '/api/import-submission/{task_id}/{vm_id}/{submission_type}/{s_id}',
	/** E45 */ deleteUploadGroup: '/task/{task_id}/vm/{vm_id}/upload-delete/{upload_id}',
	/** E47 */ uploadGroup: '/api/upload-group-details/{task_id}/{vm_id}/{upload_id}'
} as const;

/** E11 and E34 talk to the registry or GitHub before they answer. */
const SLOW_TIMEOUT_MS = 60_000;

/** E39's value for "no re-ranking". */
const NO_RERANKING = 'none';

/** What `add_job` and the Git runner write until the real software name is known. */
const PLACEHOLDER_SOFTWARE_NAMES = new Set(['software...', 'Loading...']);

/** A software as E13 lists it: only what is needed to load its details. */
interface SoftwareSummary {
	readonly id: string;
	readonly imported: boolean;
}

export function createLegacySoftwareService(options: ApiOptions): SoftwareService {
	const { http, protectedHttp, checked, successEnvelope } = createLegacyWriteClient(options);

	/** The `context` of a successful envelope; rejects if there is none. */
	function successContext(response: JsonResponse): { context: JsonObject; label: string } {
		const { envelope, label } = successEnvelope(response);
		if (!envelope.context) {
			throw new DataSourceError('invalid-response', `${label}: the response has no context`);
		}
		return { context: envelope.context, label };
	}

	/** E13 for one kind of submission. */
	async function submissionsContext(
		teamId: string,
		taskId: string,
		type: 'docker' | 'code' | 'upload'
	): Promise<JsonObject> {
		const path = expandPath(LEGACY_SOFTWARE_ENDPOINTS.submissions, {
			task_id: taskId,
			user_id: teamId,
			submission_type: type
		});
		return successContext(await http.get(path)).context;
	}

	/** The software of one kind that E13 lists, imported ones included. */
	function softwareSummaries(context: JsonObject, kind: SoftwareKind): SoftwareSummary[] {
		const list =
			kind === 'docker'
				? context.optionalObject('docker')?.raw('docker_softwares')
				: context.optionalObject('code')?.raw('submissions');
		if (list === undefined || list === null) return [];
		if (!Array.isArray(list)) {
			throw new DataSourceError(
				'invalid-response',
				`${context.path}: expected a list of ${kind} software`
			);
		}
		return skipInvalid(
			list,
			(item, path) => {
				const json = JsonObject.from(item, path);
				return { id: idOf(json, 'docker_software_id'), imported: json.has('type') };
			},
			`${context.path}.${kind}`
		);
	}

	/** E38; `undefined` for an empty answer. */
	async function softwareDetails(
		teamId: string,
		softwareId: string
	): Promise<{ response: JsonResponse; details: () => JsonObject | undefined }> {
		const response = await http.get(
			expandPath(LEGACY_SOFTWARE_ENDPOINTS.dockerDetails, {
				vm_id: teamId,
				docker_software_id: softwareId
			})
		);
		return {
			response,
			details() {
				const { context } = successContext(response);
				const details = context.optionalObject('docker_software_details');
				return details?.has('docker_software_id') ? details : undefined;
			}
		};
	}

	/** E47; `undefined` if the backend says the group does not exist. */
	async function loadUploadGroup(
		teamId: string,
		taskId: string,
		groupId: string
	): Promise<JsonObject | undefined> {
		const response = await http.get(
			expandPath(LEGACY_SOFTWARE_ENDPOINTS.uploadGroup, {
				task_id: taskId,
				vm_id: teamId,
				upload_id: groupId
			})
		);
		const envelope = decodeEnvelope(checked(response).body, response.label);
		if (envelope.failed) {
			// `Upload.objects.get` fails with "… matching query does not exist", or with "Field 'id'
			// expected a number" for IDs that cannot exist.
			if (/does not exist|expected a number/i.test(envelope.message ?? '')) return undefined;
			throw failure(response, envelope, 'the upload group could not be loaded');
		}
		const details = envelope.context?.optionalObject('upload_group_details');
		if (!details) {
			throw new DataSourceError(
				'invalid-response',
				`${response.label}: the response has no context.upload_group_details`
			);
		}
		return details;
	}

	/** The group before a change: it must exist and belong to the task (see the header). */
	async function uploadGroupToChange(
		teamId: string,
		taskId: string,
		groupId: string
	): Promise<UploadGroupDetails> {
		const stored = await loadUploadGroup(teamId, taskId, groupId);
		if (!stored) {
			throw new DataSourceError('not-found', `The upload group ${groupId} does not exist`);
		}
		const group = toUploadGroup(stored, taskId);
		if (group.imported) {
			throw new DataSourceError(
				'forbidden',
				`The upload group ${groupId} was imported from another task; it can only be changed there`
			);
		}
		return group;
	}

	async function listJobs(teamId: string, taskId: string): Promise<TeamJob[]> {
		const path = expandPath(LEGACY_SOFTWARE_ENDPOINTS.runningSoftware, {
			task_id: taskId,
			user_id: teamId,
			force_cache_refresh: 'false' // Ignored by the backend.
		});
		const { context } = successContext(await http.get(path));
		if (!context.has('running_software')) return [];
		return skipInvalid(
			context.array('running_software', (item) => item),
			toJob,
			`${context.path}.running_software`
		);
	}

	/** E14, public. */
	async function reRankingDatasets(taskId: string): Promise<ReRankingDataset[]> {
		const { context } = successContext(
			await http.get(expandPath(LEGACY_SOFTWARE_ENDPOINTS.reRankingDatasets, { task_id: taskId }))
		);
		if (!context.has('re_ranking_datasets')) return [];
		return skipInvalid(
			context.array('re_ranking_datasets', (item) => item),
			toReRankingDataset,
			`${context.path}.re_ranking_datasets`
		);
	}

	return {
		async listSoftware({ teamId }, taskId, kind) {
			const context = await submissionsContext(teamId, taskId, kind);
			const summaries = softwareSummaries(context, kind);
			const entries = await Promise.all(
				summaries.map(async ({ id, imported }) => {
					try {
						const details = (await softwareDetails(teamId, id)).details();
						return details ? toSoftwareEntry(details, kind, imported, options.baseUrl) : undefined;
					} catch (error) {
						// Like `skipInvalid`: one broken record should not hide the rest of the list.
						if (!(error instanceof DataSourceError && error.kind === 'invalid-response')) {
							throw error;
						}
						console.warn(`${error.message} - skipped this software`);
						return undefined;
					}
				})
			);
			return {
				software: entries.filter((entry) => entry !== undefined),
				resources: toResources(context.raw('resources'), `${context.path}.resources`)
			};
		},

		async getSoftware({ teamId }, taskId, softwareId) {
			// The backend's IDs are integers; anything else fails with HTTP 500 there.
			if (!/^\d+$/.test(softwareId)) return undefined;

			const { response, details } = await softwareDetails(teamId, softwareId);
			if (response.status === 500) {
				// E38 answers an unknown ID with 500, like any other failure. Only the team's lists tell
				// them apart.
				const [docker, code] = await Promise.all([
					submissionsContext(teamId, taskId, 'docker'),
					submissionsContext(teamId, taskId, 'code')
				]);
				const known = [
					...softwareSummaries(docker, 'docker'),
					...softwareSummaries(code, 'code')
				].some(({ id }) => id === softwareId);
				if (!known) return undefined;
			}
			const software = details();
			// E38 does not check the team; another team's software is not this team's to see.
			if (!software || software.optionalString('vm_id') !== teamId) return undefined;
			const kind: SoftwareKind = software.optionalNonEmptyString('source_code_commit')
				? 'code'
				: 'docker';
			return toSoftwareEntry(
				software,
				kind,
				software.optionalString('task_id') !== taskId,
				options.baseUrl
			);
		},

		async addDockerSoftware({ teamId }, taskId, software) {
			const models = (software.huggingFaceModels ?? [])
				.map((model) => model.trim())
				.filter(Boolean);
			const response = await http.post(
				expandPath(LEGACY_SOFTWARE_ENDPOINTS.addDocker, { task_id: taskId, vm_id: teamId }),
				{
					body: {
						image: software.image.trim(),
						command: software.command,
						inputJob: [...software.inputSoftwareIds],
						...(models.length > 0 ? { mount_hf_model: models } : {})
					},
					timeoutMs: SLOW_TIMEOUT_MS
				}
			);
			let context: JsonObject;
			try {
				context = successContext(response).context;
			} catch (cause) {
				// The backend creates the software before it mounts the models; a failure of the mount is
				// reported like a validation error, although the software exists.
				if (models.length === 0 || !(cause instanceof DataSourceError)) throw cause;
				throw new DataSourceError(
					cause.kind,
					`${cause.message}. If the image and command were accepted, the software was created without the Hugging Face models.`,
					{ status: cause.status, cause }
				);
			}
			return toSoftwareEntry(context, 'docker', false, options.baseUrl);
		},

		async updateSoftware({ teamId }, taskId, softwareId, details) {
			const path = expandPath(LEGACY_SOFTWARE_ENDPOINTS.saveDocker, {
				task_id: taskId,
				vm_id: teamId,
				docker_software_id: softwareId
			});
			// The backend sets missing re-ranking flags to false, so both are always sent.
			successEnvelope(
				await protectedHttp.post(path, {
					body: {
						display_name: details.name.trim(),
						description: details.description,
						paper_link: details.paperUrl.trim(),
						ir_re_ranker: details.reRanker,
						ir_re_ranking_input: details.reRankingInput
					}
				})
			);
		},

		async deleteSoftware({ teamId }, taskId, softwareId) {
			const path = expandPath(LEGACY_SOFTWARE_ENDPOINTS.deleteDocker, {
				task_id: taskId,
				vm_id: teamId,
				docker_software_id: softwareId
			});
			// 202 on success; 500 with a message if it has reviewed runs or does not exist.
			successEnvelope(await http.get(path));
		},

		async runSoftware({ teamId }, taskId, request) {
			// Like the old frontend, the form follows what the software declares (E38). This also
			// keeps E39 from running another team's software (audit S2).
			const details = (await softwareDetails(teamId, request.softwareId)).details();
			if (!details || details.optionalString('vm_id') !== teamId) {
				throw new DataSourceError(
					'not-found',
					`The software ${request.softwareId} is not a software of the team ${teamId}`
				);
			}
			const software = toSoftwareEntry(details, 'docker', false, options.baseUrl);
			const form = runForm(software, request);

			// A re-ranker runs on the dataset its input runs were made on; others ignore the choice.
			let datasetId = request.datasetId;
			let reRankingDatasetId: string = NO_RERANKING;
			const requested = request.reRankingDatasetId?.trim();
			if (software.reRanker && requested) {
				const reRanking = (await reRankingDatasets(taskId)).find(({ id }) => id === requested);
				if (!reRanking) {
					throw new DataSourceError('not-found', `The task has no re-ranking dataset ${requested}`);
				}
				datasetId = reRanking.sourceDatasetId ?? datasetId;
				reRankingDatasetId = requested;
			}

			const path = expandPath(LEGACY_SOFTWARE_ENDPOINTS.runDocker, {
				task_id: taskId,
				vm_id: teamId,
				dataset_id: datasetId,
				docker_software_id: request.softwareId,
				docker_resources: request.resources,
				rerank_dataset: reRankingDatasetId
			});
			// 202 when scheduled; HTTP 200 with `status: 1` for a refusal.
			successEnvelope(await protectedHttp.post(path, { body: form, timeoutMs: SLOW_TIMEOUT_MS }));
		},

		async getDockerEnvironment({ teamId }, taskId, options = {}) {
			const params = { task_id: taskId, user_id: teamId };
			if (options.refresh) {
				const { context } = successContext(
					await http.get(expandPath(LEGACY_SOFTWARE_ENDPOINTS.refreshImages, params), undefined, {
						timeoutMs: SLOW_TIMEOUT_MS
					})
				);
				const docker = dockerData(context);
				if (docker) return toDockerEnvironment(docker, undefined);
				// Without the Docker pipeline there is nothing to refresh; E10 says whether it is an IR task.
			}
			const { context } = successContext(
				await http.get(expandPath(LEGACY_SOFTWARE_ENDPOINTS.team, params))
			);
			const irTask = context.optionalObject('task')?.optionalBoolean('is_ir_task') === true;
			const docker = dockerData(context);
			return docker ? toDockerEnvironment(docker, irTask) : { images: [], irTask };
		},

		async getRegistryCredentials({ teamId }, taskId) {
			// E10 without `force-refresh`, which would recreate the token.
			const { context } = successContext(
				await http.get(
					expandPath(LEGACY_SOFTWARE_ENDPOINTS.team, { task_id: taskId, user_id: teamId })
				)
			);
			const docker = dockerData(context);
			const user = docker?.optionalNonEmptyString('docker_registry_user');
			const password = docker?.optionalNonEmptyString('docker_registry_token');
			return user && password ? { user, password } : undefined;
		},

		listReRankingDatasets: reRankingDatasets,

		async listUploadGroups({ teamId }, taskId) {
			const context = await submissionsContext(teamId, taskId, 'upload');
			if (!context.has('all_uploadgroups')) return [];
			return skipInvalid(
				context.array('all_uploadgroups', (item) => item),
				(item, path) => {
					const json = JsonObject.from(item, path);
					// E13 lists ID and name only; the rest is unknown until E47.
					return {
						id: idOf(json, 'id'),
						name: json.optionalString('display_name') ?? '',
						imported: json.has('type')
					} satisfies UploadGroupDetails;
				},
				`${context.path}.all_uploadgroups`
			);
		},

		async getUploadGroup({ teamId }, taskId, groupId) {
			const group = await loadUploadGroup(teamId, taskId, groupId);
			return group && toUploadGroup(group, taskId);
		},

		async updateUploadGroup({ teamId }, taskId, groupId, details) {
			const group = await uploadGroupToChange(teamId, taskId, groupId);
			// A missing `upload_metadata` would erase the stored answers (audit M4).
			const metadata = details.metadata ?? group.metadata;
			const path = expandPath(LEGACY_SOFTWARE_ENDPOINTS.saveUploadGroup, {
				task_id: taskId,
				vm_id: teamId,
				upload_id: groupId
			});
			successEnvelope(
				await protectedHttp.post(path, {
					body: {
						display_name: details.name.trim(),
						description: details.description,
						paper_link: details.paperUrl.trim(),
						...(metadata ? { upload_metadata: metadata } : {})
					}
				})
			);
		},

		async deleteUploadGroup({ teamId }, taskId, groupId) {
			await uploadGroupToChange(teamId, taskId, groupId);
			const response = await http.get(
				expandPath(LEGACY_SOFTWARE_ENDPOINTS.deleteUploadGroup, {
					task_id: taskId,
					vm_id: teamId,
					upload_id: groupId
				})
			);
			const { envelope, label } = successEnvelope(response);
			// The handler's exception path answers `status: 0` with "Failed<reason>".
			if (envelope.message?.startsWith('Failed')) {
				throw new DataSourceError('server', `${label}: ${envelope.message}`, {
					status: response.status
				});
			}
		},

		listJobs: ({ teamId }, taskId) => listJobs(teamId, taskId),

		async stopJob({ teamId }, taskId, jobId) {
			// E40 stops any job whose UUID it is given; only stop one of the team's.
			const jobs = await listJobs(teamId, taskId);
			if (!jobs.some((job) => job.id === jobId)) {
				throw new DataSourceError(
					'not-found',
					`The job ${jobId} is not a running job of the team ${teamId}`
				);
			}
			const response = await http.get(
				expandPath(LEGACY_SOFTWARE_ENDPOINTS.stopJob, {
					task_id: taskId,
					user_id: teamId,
					run_id: jobId
				})
			);
			const envelope = decodeEnvelope(checked(response).body, response.label);
			if (envelope.failed) {
				const gone = /could not find/i.test(envelope.message ?? '');
				throw new DataSourceError(
					gone ? 'not-found' : 'server',
					`${response.label}: ${envelope.message ?? 'the job could not be stopped'}`,
					{ status: response.status }
				);
			}
		},

		async listImportableSubmissions({ teamId }) {
			const response = await http.get(
				expandPath(LEGACY_SOFTWARE_ENDPOINTS.submissionsOfTeam, { vm_id: teamId })
			);
			const envelope = decodeEnvelope(checked(response).body, response.label);
			if (envelope.failed) {
				throw failure(response, envelope, 'the submissions of the team could not be loaded');
			}
			const context = envelope.context;
			if (!context?.has('submissions_of_user')) return [];
			return skipInvalid(
				context.array('submissions_of_user', (item) => item),
				toImportableSubmission,
				`${context.path}.submissions_of_user`
			);
		},

		async importSubmission({ teamId }, taskId, submission) {
			const response = await http.get(
				expandPath(LEGACY_SOFTWARE_ENDPOINTS.importSubmission, {
					task_id: taskId,
					vm_id: teamId,
					submission_type: submission.kind,
					s_id: submission.id
				})
			);
			// The old frontend ignored the answer; here a failure is reported.
			const envelope = decodeEnvelope(checked(response).body, response.label);
			if (envelope.failed) {
				throw failure(
					response,
					envelope,
					'the submission could not be imported (it may not exist or not belong to the team)'
				);
			}
		}
	};
}

function failure(response: JsonResponse, envelope: LegacyEnvelope, fallback: string) {
	return new DataSourceError('server', `${response.label}: ${envelope.message ?? fallback}`, {
		status: response.status
	});
}

/** The software dict of the backend (`_docker_software_to_dict`), from E34 or E38. */
function toSoftwareEntry(
	software: JsonObject,
	kind: SoftwareKind,
	imported: boolean,
	baseUrl: string
): TeamSoftwareEntry {
	return {
		id: idOf(software, 'docker_software_id'),
		kind,
		name: software.optionalString('display_name') ?? '',
		description: software.optionalNonEmptyString('description'),
		paperUrl: httpUrlOrUndefined(software.optionalString('paper_link')),
		image: software.optionalNonEmptyString('user_image_name'),
		tiraImage: software.optionalNonEmptyString('tira_image_name'),
		publicImage: software.optionalNonEmptyString('public_image_name'),
		command: software.optionalNonEmptyString('command'),
		reRanker: software.optionalBoolean('ir_re_ranker') === true,
		reRankingInput: software.optionalBoolean('ir_re_ranking_input') === true,
		inputSoftwareIds: inputSoftwareIds(software),
		// Several models are separated by whitespace.
		huggingFaceModels: (software.optionalString('mount_hf_model') ?? '')
			.split(/\s+/)
			.filter(Boolean),
		environmentVariables: stringList(jsonOrText(software.raw('forward_environment_variable'))),
		mounts: objectKeys(jsonOrText(software.raw('mount_config'))),
		workflowConfiguration: workflowSettings(jsonOrText(software.raw('workflow_configuration'))),
		releasedForUsers: software.optionalBoolean('released_for_users') === true,
		humanReview: {
			code: humanStatus(software.optionalString('code_review')),
			execution: humanStatus(software.optionalString('execution_review')),
			comment: software.optionalString('review_comment') ?? ''
		},
		imported,
		sourceCode: sourceCodeOf(software),
		codeUrl: httpUrlOrUndefined(software.optionalString('link_code')),
		workdir: software.optionalNonEmptyString('tira_image_workdir'),
		networkOnRequest: software.optionalBoolean('allow_network_access_on_request') === true,
		tryRunMetadataUrl: tryRunMetadataUrl(software, baseUrl)
	};
}

/**
 * The backend links GitHub remotes only; this also finds the page of a remote that is an SSH
 * address (`git@host:owner/repo.git`) or a Git URL, at the commit if it is known.
 */
function browsableRemote(remote: string, commit: string | undefined): string | undefined {
	const match = /^(?:git@|ssh:\/\/git@|https?:\/\/)([\w.-]+)[:/](.+?)(?:\.git)?\/?$/.exec(remote);
	if (!match) return undefined;
	const page = `https://${match[1]}/${match[2]}`;
	return commit && match[1] === 'github.com' ? `${page}/tree/${commit}` : page;
}

/** `source_code_remotes` is `[{ display_name, name, href? }]`: the name of the remote and its URL. */
function sourceCodeOf(software: JsonObject): TeamSoftwareEntry['sourceCode'] {
	const remotes = jsonOrText(software.raw('source_code_remotes'));
	const branch = software.optionalNonEmptyString('source_code_active_branch');
	const commit = software.optionalNonEmptyString('source_code_commit');
	const listed = (Array.isArray(remotes) ? remotes : []).flatMap((remote) =>
		isRecord(remote) && typeof remote.name === 'string' && remote.name
			? [
					{
						name: typeof remote.display_name === 'string' ? remote.display_name : remote.name,
						url: remote.name,
						commitUrl:
							httpUrlOrUndefined(typeof remote.href === 'string' ? remote.href : undefined) ??
							browsableRemote(remote.name, commit)
					}
				]
			: []
	);
	return branch || commit || listed.length > 0 ? { branch, commit, remotes: listed } : undefined;
}

/** Only the details for admins have `try_run_metadata`: the upload of the metadata to rebuild it. */
function tryRunMetadataUrl(software: JsonObject, baseUrl: string): string | undefined {
	const metadata = software.raw('try_run_metadata');
	const uuid = isRecord(metadata) ? metadata.uuid : undefined;
	return typeof uuid === 'string' && /^[\w-]+$/.test(uuid)
		? buildUrl(baseUrl, `/v1/anonymous/${uuid}.zip`)
		: undefined;
}

/** A value that may arrive as JSON text. */
function jsonOrText(value: unknown): unknown {
	return typeof value === 'string' ? parseJson(value) : value;
}

function stringList(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
}

/** `mount_config` is `{ name: mode }`; only the names matter to the team. */
function objectKeys(value: unknown): string[] {
	return isRecord(value) ? Object.keys(value) : [];
}

/** Like `workflow_fields` of `ExistingDockerSubmission.vue`: all keys but `workflow_configuration`. */
function workflowSettings(value: unknown): Record<string, string> {
	if (!isRecord(value)) return {};
	return Object.fromEntries(
		Object.entries(value)
			.filter(([key, setting]) => key !== 'workflow_configuration' && setting != null)
			.map(([key, setting]) => [
				key,
				typeof setting === 'string'
					? setting
					: typeof setting === 'object'
						? JSON.stringify(setting)
						: String(setting)
			])
	);
}

/**
 * The multipart form of E39, as `ExistingDockerSubmission.vue` builds it: only the environment
 * variables and mounts the software declares. Rejects what the old form refused, before anything
 * is sent. Values of variables never appear in messages; they may be secrets.
 */
function runForm(software: TeamSoftwareEntry, request: SoftwareRunRequest): FormData {
	const form = new FormData();
	if (software.environmentVariables.length > 0) {
		const values: Record<string, string> = {};
		for (const name of software.environmentVariables) {
			const value = request.environment?.[name];
			if (value === undefined) {
				throw new DataSourceError(
					'invalid-data',
					`The software needs a value for the environment variable ${name}`
				);
			}
			values[name] = value;
		}
		form.append('forward_environment_variable', JSON.stringify(values));
	}
	if (software.mounts.length > 0) {
		const config: Record<string, unknown> = {};
		const uploads: [string, Blob, string][] = [];
		for (const name of software.mounts) {
			const mount: SoftwareMount = request.mounts?.[name] ?? { kind: 'empty' };
			if (mount.kind === 'empty') {
				config[name] = 'EMPTY_DIR';
			} else if (mount.kind === 'output-of') {
				const runId = mount.runId.trim();
				if (!runId) {
					throw new DataSourceError(
						'invalid-data',
						`Please provide a run ID for the mount ${name}`
					);
				}
				config[name] = { source: 'OUTPUT_OF_OTHER_EXECUTION', run_id: runId };
			} else {
				const fileName = mount.file instanceof File ? mount.file.name : '';
				if (!fileName.toLowerCase().endsWith('.zip')) {
					throw new DataSourceError(
						'invalid-data',
						`Please select a .zip file for the mount ${name}`
					);
				}
				config[name] = 'UPLOAD_DIRECTORY';
				uploads.push([name, mount.file, fileName]);
			}
		}
		form.append('mount_config', JSON.stringify(config));
		for (const [name, file, fileName] of uploads) {
			form.append(`mount_config_upload_${encodeURIComponent(name)}`, file, fileName);
		}
	}
	return form;
}

/**
 * The first input of a software, as an ID that E34 accepts (`upload-<id>` for an upload group).
 * Further inputs are only listed by name (`previous_stages`), so they are not known here.
 */
function inputSoftwareIds(software: JsonObject): string[] {
	if (software.has('input_docker_software_id')) {
		return [idOf(software, 'input_docker_software_id')];
	}
	if (software.has('input_upload_id')) return [`upload-${idOf(software, 'input_upload_id')}`];
	return [];
}

/** `settings.AVAILABLE_RESOURCES`: `{ key: { cores, ram, gpu, description, key } }`. */
function toResources(value: unknown, path: string): ComputeResources[] {
	if (!isRecord(value)) return [];
	return skipInvalid(
		Object.entries(value),
		([key, resource], itemPath) => {
			const json = JsonObject.from(resource, itemPath);
			const id = json.optionalNonEmptyString('key') ?? key;
			return {
				id,
				label: json.optionalNonEmptyString('description') ?? id,
				cores: leadingCount(json.raw('cores')),
				ramGb: leadingCount(json.raw('ram')),
				// `0` or a description like `1-nvidia-1080`.
				gpus: leadingCount(json.raw('gpu'))
			};
		},
		path
	);
}

/** A count as a number, or the number a string starts with (`"10"`, `"1-nvidia-1080"`). */
function leadingCount(value: unknown): number | undefined {
	if (typeof value === 'number') return Number.isInteger(value) && value >= 0 ? value : undefined;
	if (typeof value !== 'string') return undefined;
	const match = /^\s*(\d+)/.exec(value);
	return match ? Number(match[1]) : undefined;
}

/** `context.docker`, which is `false` for tasks without the Docker pipeline. */
function dockerData(context: JsonObject): JsonObject | undefined {
	const docker = context.raw('docker');
	return isRecord(docker) ? context.object('docker') : undefined;
}

/** `load_docker_data` of the backend. */
function toDockerEnvironment(docker: JsonObject, irTask: boolean | undefined): DockerEnvironment {
	// The credentials are left out; `getRegistryCredentials` loads them on demand.
	const password = docker.optionalNonEmptyString('docker_registry_token');
	const help = docker.optionalNonEmptyString('docker_software_help');
	return {
		images: docker.has('docker_images')
			? skipInvalid(
					docker.array('docker_images', (item) => item),
					toDockerImage,
					`${docker.path}.docker_images`
				)
			: [],
		lastRefresh: pythonTime(docker.optionalString('docker_images_last_refresh')),
		nextRefresh: pythonTime(docker.optionalString('docker_images_next_refresh')),
		help: help && password ? maskSecret(help, password) : help,
		irTask: docker.optionalBoolean('task_is_an_information_retrieval_task') ?? irTask ?? false
	};
}

/** The help text contains `docker login -u <user> -p <password>`. */
function maskSecret(text: string, secret: string): string {
	// A very short "secret" would mangle the text; real tokens are long.
	return secret.length >= 8 ? text.replaceAll(secret, '<password>') : text;
}

/** `str(datetime)` of Python (`2024-05-01 10:11:12.123+00:00`), or `"None"`. */
function pythonTime(value: string | undefined): string | undefined {
	const text = value?.trim();
	if (!text || text === 'None') return undefined;
	return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(text) ? text.replace(' ', 'T') : text;
}

/** `docker_images_in_user_repository`: `{ image, architecture, created, size, raw_size, digest }`. */
function toDockerImage(item: unknown, path: string): DockerImage {
	const json = JsonObject.from(item, path);
	const size = json.raw('raw_size');
	return {
		name: json.nonEmptyString('image'),
		createdAt: json.optionalNonEmptyString('created'),
		// `size` is human-readable ("1.2 GB"); `raw_size` is in bytes.
		size: typeof size === 'number' && size >= 0 ? size : undefined
	};
}

function toReRankingDataset(item: unknown, path: string): ReRankingDataset {
	const json = JsonObject.from(item, path);
	const id = json.nonEmptyString('dataset_id');
	return {
		id,
		name: json.optionalNonEmptyString('display_name') ?? id,
		sourceDatasetId: json.optionalNonEmptyString('original_dataset_id')
	};
}

/** `upload_to_dict` of the backend (E47). */
function toUploadGroup(group: JsonObject, taskId: string): UploadGroupDetails {
	const groupTaskId = group.optionalNonEmptyString('task_id');
	return {
		id: idOf(group, 'id'),
		name: group.optionalString('display_name') ?? '',
		description: group.optionalNonEmptyString('description'),
		paperUrl: httpUrlOrUndefined(group.optionalString('paper_link')),
		renameTo: group.optionalNonEmptyString('rename_to'),
		metadata: metadataOf(group.raw('upload_metadata')),
		// A cloned group keeps the task it was uploaded to.
		imported: groupTaskId !== undefined && groupTaskId !== taskId
	};
}

/** The answers of the upload form: an object, or the same as JSON text. */
function metadataOf(value: unknown): Readonly<Record<string, unknown>> | undefined {
	const parsed = typeof value === 'string' ? parseJson(value) : value;
	return isRecord(parsed) && Object.keys(parsed).length > 0 ? parsed : undefined;
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

/**
 * A job as `add_job` and the workers store it in `RunningProcesses.details`:
 * `{ run_id, execution: { scheduling, execution, evaluation }, stdOutput, started_at, job_config }`.
 */
function toJob(item: unknown, path: string): TeamJob {
	// Rows saved as JSON text of JSON arrive as a string.
	const json = JsonObject.from(typeof item === 'string' ? parseJson(item) : item, path);
	const config = json.raw('job_config');
	const softwareName = isRecord(config) ? config['software_name'] : undefined;
	const dataset = isRecord(config) ? config['dataset'] : undefined;
	const startedAt = json.raw('started_at');
	const output = json.raw('stdOutput');
	return {
		id: json.nonEmptyString('run_id'),
		softwareName:
			typeof softwareName === 'string' &&
			softwareName.trim() &&
			!PLACEHOLDER_SOFTWARE_NAMES.has(softwareName)
				? softwareName
				: undefined,
		datasetId: typeof dataset === 'string' && dataset.trim() ? dataset : undefined,
		state: jobState(json.raw('execution')),
		// `pending` until a worker picks the job up.
		startedAt:
			typeof startedAt === 'string' && startedAt.trim() && startedAt !== 'pending'
				? startedAt
				: undefined,
		output: typeof output === 'string' && output.trim() ? output : undefined
	};
}

function jobState(execution: unknown): TeamJob['state'] {
	if (!isRecord(execution)) return undefined;
	const scheduling = execution['scheduling'];
	if (scheduling === 'pending' || scheduling === 'running') return 'scheduled';
	// Once scheduled, the job runs until it is evaluated; `failed` is neither.
	if (scheduling === 'done') return 'running';
	return undefined;
}

/** `submissions_of_user`: `{ title: "<task>/<name>", task_id, type, id }`. */
function toImportableSubmission(item: unknown, path: string): ImportableSubmission {
	const json = JsonObject.from(item, path);
	const kind = json.string('type');
	if (kind !== 'docker' && kind !== 'upload') {
		throw new DataSourceError('invalid-response', `${path}.type: unknown type "${kind}"`);
	}
	const taskId = json.nonEmptyString('task_id');
	const title = json.optionalString('title') ?? '';
	return {
		id: idOf(json, 'id'),
		kind,
		name: title.startsWith(`${taskId}/`) ? title.slice(taskId.length + 1) : title,
		taskId
	};
}

function humanStatus(value: string | undefined): HumanReviewStatus {
	return value === 'approved' || value === 'rejected' ? value : 'pending';
}
