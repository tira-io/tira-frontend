/**
 * `AnonymousSubmissionService` for the current TIRA API (`/v1/anonymous/…`, DRF views).
 *
 * Quirks handled here, besides those of `write-client.ts`:
 * - An unknown upload is HTTP 500 with `{"status": 1, "message": "Run with uuid … does not
 *   exist."}` (a JSON string sent as HTML), never 404. Only that message means "unknown"; any other
 *   500 is a failure. An unknown `ir_metadata` document is the same ("Metadata with name … does not
 *   exist.").
 * - `metadata_git_repo` and `metadata_has_notebook` are left out when the upload has no metadata;
 *   `created` is a day (`2025-01-31`).
 * - Claiming (E50) is a DRF view, which Django does not check for CSRF; like the other exempt
 *   endpoints it is sent without the token. Its errors are HTTP 500 with the same JSON string, its
 *   `status` is the string `"0"`, and a new upload group's ID is a number.
 * - Claiming into a new group (no `upload_group`) overwrites an existing team's VM record
 *   (password, host, ports) with placeholders (S7). That is the backend's behaviour and the only
 *   way to create a group with the claim; the old frontend does the same. An upload can be claimed
 *   more than once.
 * - The upload ID is the secret that grants the claim. It is in every URL, so error messages (which
 *   start with the request) show it abbreviated, and it is never logged. Legacy IDs are UUIDs; an ID
 *   with other characters cannot address an upload in these routes (`….zip` would even hit the
 *   download, whose GET writes files on the server), so it is treated as unknown without a request.
 * - The ZIP (E52) and the notebook (E53) are links. The notebook is user-provided HTML served on
 *   the API's origin (possible stored XSS): open it in a new tab with `rel="noopener noreferrer"`,
 *   never in an iframe of the app.
 */
import type { AnonymousSubmissionService } from '../../anonymous-submission-service.ts';
import { DataSourceError } from '../../errors.ts';
import { buildUrl, expandPath, type ApiOptions, type JsonResponse } from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { withSecret } from '../../internal/secret.ts';
import type { AnonymousSubmission, ClaimTarget, RunMetadata } from '../../model.ts';
import { decodeEnvelope, legacyErrorMessage } from './envelope.ts';
import { createLegacyWriteClient } from './write-client.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_ANONYMOUS_ENDPOINTS = {
	/** E49 */ submission: '/v1/anonymous/{uuid}',
	/** E50 */ claim: '/v1/anonymous/claim/{vm_id}/{uuid}',
	/** E51 */ metadata: '/v1/anonymous/view/{uuid}/metadata/{metadata}',
	/** E52 */ download: '/v1/anonymous/{uuid}.zip',
	/** E53 */ notebook: '/v1/anonymous/view/{uuid}/jupyter-notebook.html'
} as const;

/** What the legacy routes can address: the UUIDs the backend creates, and similar IDs. */
const ADDRESSABLE_ID = /^[A-Za-z0-9_-]+$/;

export function createLegacyAnonymousSubmissionService(
	options: ApiOptions
): AnonymousSubmissionService {
	const { http, checked } = createLegacyWriteClient(options);
	const { baseUrl } = options;

	/** Whether a failed response says that the upload (or a document of it) does not exist. */
	function isUnknown(response: JsonResponse): boolean {
		if (response.status !== 500) return false;
		const message = legacyErrorMessage(response.body);
		return message !== undefined && /does not exist/i.test(message);
	}

	return {
		getSubmission: (id) =>
			withSecret(id, async (uuid) => {
				if (!ADDRESSABLE_ID.test(uuid)) return undefined;
				const response = await http.get(
					expandPath(LEGACY_ANONYMOUS_ENDPOINTS.submission, { uuid })
				);
				if (isUnknown(response)) return undefined;
				return toSubmission(JsonObject.from(checked(response).body, response.label));
			}),

		getMetadata: (id, name) =>
			withSecret(id, async (uuid) => {
				if (!ADDRESSABLE_ID.test(uuid) || !name.trim()) return undefined;
				const path = expandPath(LEGACY_ANONYMOUS_ENDPOINTS.metadata, { uuid, metadata: name });
				const response = await http.get(path);
				if (isUnknown(response)) return undefined;
				return toMetadata(JsonObject.from(checked(response).body, response.label));
			}),

		claim: ({ teamId }, id, target) =>
			withSecret(id, async (uuid) => {
				if (!ADDRESSABLE_ID.test(uuid)) {
					throw new DataSourceError('not-found', 'There is no upload with this ID');
				}
				const path = expandPath(LEGACY_ANONYMOUS_ENDPOINTS.claim, { vm_id: teamId, uuid });
				const response = await http.post(path, { body: claimBody(target) });
				if (isUnknown(response)) {
					throw new DataSourceError(
						'not-found',
						`${response.label}: there is no upload with this ID`,
						{
							status: response.status
						}
					);
				}
				const body = checked(response).body;
				const envelope = decodeEnvelope(body, response.label);
				if (envelope.failed) {
					throw new DataSourceError(
						'server',
						`${response.label}: ${envelope.message ?? 'the backend reported a failure'}`,
						{ status: response.status }
					);
				}
				return uploadGroupId(JsonObject.from(body, response.label), response.label);
			}),

		getDownloadUrl(id) {
			return buildUrl(
				baseUrl,
				expandPath(LEGACY_ANONYMOUS_ENDPOINTS.download, { uuid: id.trim() })
			);
		},

		getNotebookUrl(submission) {
			if (!submission.hasNotebook) return undefined;
			return buildUrl(
				baseUrl,
				expandPath(LEGACY_ANONYMOUS_ENDPOINTS.notebook, { uuid: submission.id })
			);
		}
	};
}

/** E50's body: an existing upload group, or the description of a new one (all three keys). */
function claimBody(target: ClaimTarget): Record<string, string> {
	if (target.kind === 'existing-group') return { upload_group: target.groupId };
	return {
		display_name: target.name.trim(),
		description: target.description,
		paper_link: target.paperUrl.trim()
	};
}

function toSubmission(json: JsonObject): AnonymousSubmission {
	const hasMetadata = json.optionalBoolean('has_metadata') === true;
	return {
		id: json.nonEmptyString('uuid'),
		datasetId: json.nonEmptyString('dataset_id'),
		createdAt: json.nonEmptyString('created'),
		metadataNames: hasMetadata ? json.nonEmptyStrings('available_metadata') : [],
		hasNotebook: hasMetadata && json.optionalBoolean('metadata_has_notebook') === true,
		gitRepository: hasMetadata
			? httpUrlOrUndefined(json.optionalString('metadata_git_repo'))
			: undefined
	};
}

function toMetadata(json: JsonObject): RunMetadata {
	json.optionalObject('metadata'); // Rejects anything but an object.
	const fields = json.raw('metadata');
	return {
		fields: isRecord(fields) ? fields : {},
		raw: json.optionalString('raw_metadata') ?? ''
	};
}

/** `upload_group` is the ID that was sent (a string) or a new group's (a number). */
function uploadGroupId(json: JsonObject, label: string): string {
	const value = json.raw('upload_group');
	if (
		(typeof value === 'string' && value.trim()) ||
		(typeof value === 'number' && Number.isFinite(value))
	) {
		return String(value);
	}
	throw new DataSourceError(
		'invalid-response',
		`${label}.upload_group: expected an upload group ID`
	);
}
