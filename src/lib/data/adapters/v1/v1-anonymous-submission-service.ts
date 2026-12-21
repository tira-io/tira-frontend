/**
 * `AnonymousSubmissionService` for the planned TIRA 1.0 REST API.
 *
 * **All endpoints here are proposals.** The target specification has no anonymous uploads at all;
 * the legacy `/v1/anonymous/…` tree is outside it. They are proposed in
 * `docs/v1-proposal/registration-and-claims.md` (C1–C5) and marked `PROPOSAL` below. They fix the
 * legacy flaws: an unknown upload is 404 (not 500), claiming never overwrites team data (S7) and
 * names the team in the body instead of a path segment, the ZIP download has no side effects, and
 * the notebook is served sandboxed (no stored XSS on the API's origin).
 *
 * The upload ID is the secret that grants the claim. It is in every URL, so error messages (which
 * start with the request) show it abbreviated, and it is never logged.
 *
 * Until the backend implements them, this service only works against a mock of the proposal.
 */
import type { AnonymousSubmissionService } from '../../anonymous-submission-service.ts';
import { DataSourceError } from '../../errors.ts';
import {
	assertOk,
	buildUrl,
	createHttpClient,
	expandPath,
	type ApiOptions,
	type JsonResponse
} from '../../internal/http.ts';
import { isRecord, JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import { withSecret } from '../../internal/secret.ts';
import type { AnonymousSubmission, ClaimTarget, RunMetadata } from '../../model.ts';
import { v1CsrfToken } from './csrf.ts';
import { problemMessage } from './problem.ts';

/** The endpoints this adapter uses, written as in the proposal. */
const V1_ANONYMOUS_ENDPOINTS = {
	/** PROPOSAL C1: the upload; 404 if unknown (replaces E49). */
	upload: '/v1/anonymous-uploads/{uploadId}',
	/** PROPOSAL C2: one `ir_metadata` document; 404 if unknown (replaces E51). */
	metadata: '/v1/anonymous-uploads/{uploadId}/metadata/{name}',
	/** PROPOSAL C3: claims the upload for a team (replaces E50). */
	claims: '/v1/anonymous-uploads/{uploadId}/claims',
	/** PROPOSAL C4: the files as ZIP, without side effects (replaces E52). */
	download: '/v1/anonymous-uploads/{uploadId}/files.zip',
	/** PROPOSAL C5: the notebook as sandboxed HTML (replaces E53). */
	notebook: '/v1/anonymous-uploads/{uploadId}/notebook.html'
} as const;

export function createV1AnonymousSubmissionService({
	baseUrl,
	fetch
}: ApiOptions): AnonymousSubmissionService {
	const csrfToken = v1CsrfToken(createHttpClient({ baseUrl, fetch, credentials: 'include' }));
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });

	return {
		getSubmission: (id) =>
			withSecret(id, async (uploadId) => {
				if (!uploadId) return undefined;
				const response = await http.get(expandPath(V1_ANONYMOUS_ENDPOINTS.upload, { uploadId }));
				if (response.status === 404) return undefined;
				return toSubmission(JsonObject.from(checked(response).body, response.label));
			}),

		getMetadata: (id, name) =>
			withSecret(id, async (uploadId) => {
				if (!uploadId || !name.trim()) return undefined;
				const response = await http.get(
					expandPath(V1_ANONYMOUS_ENDPOINTS.metadata, { uploadId, name })
				);
				if (response.status === 404) return undefined;
				return toMetadata(JsonObject.from(checked(response).body, response.label));
			}),

		claim: ({ teamId }, id, target) =>
			withSecret(id, async (uploadId) => {
				if (!uploadId) throw new DataSourceError('not-found', 'There is no upload with this ID');
				const response = checked(
					await http.post(expandPath(V1_ANONYMOUS_ENDPOINTS.claims, { uploadId }), {
						body: claimBody(teamId, target)
					})
				);
				return JsonObject.from(response.body, response.label).nonEmptyString('uploadGroupId');
			}),

		getDownloadUrl(id) {
			return buildUrl(
				baseUrl,
				expandPath(V1_ANONYMOUS_ENDPOINTS.download, { uploadId: id.trim() })
			);
		},

		getNotebookUrl(submission) {
			if (!submission.hasNotebook) return undefined;
			return buildUrl(
				baseUrl,
				expandPath(V1_ANONYMOUS_ENDPOINTS.notebook, { uploadId: submission.id })
			);
		}
	};
}

/**
 * A refusal the user can act on (409 already claimed, 422 the run fails the dataset's format
 * check) is `server` with the problem's detail; everything else maps by status.
 */
function checked(response: JsonResponse): JsonResponse {
	try {
		return assertOk(response, problemMessage);
	} catch (error) {
		if (error instanceof DataSourceError && (response.status === 409 || response.status === 422)) {
			throw new DataSourceError('server', error.message, {
				status: error.status,
				problem: error.problem
			});
		}
		throw error;
	}
}

function claimBody(teamId: string, target: ClaimTarget): Record<string, unknown> {
	if (target.kind === 'existing-group') return { teamId, uploadGroupId: target.groupId };
	return {
		teamId,
		uploadGroup: {
			name: target.name.trim(),
			description: target.description,
			paperUrl: target.paperUrl.trim() || undefined
		}
	};
}

function toSubmission(json: JsonObject): AnonymousSubmission {
	return {
		id: json.nonEmptyString('id'),
		datasetId: json.nonEmptyString('datasetId'),
		createdAt: json.nonEmptyString('createdAt'),
		metadataNames: json.nonEmptyStrings('metadataNames'),
		hasNotebook: json.optionalBoolean('hasNotebook') === true,
		gitRepository: httpUrlOrUndefined(json.optionalString('gitRepository'))
	};
}

function toMetadata(json: JsonObject): RunMetadata {
	json.object('metadata'); // Rejects anything but an object.
	const fields = json.raw('metadata');
	return {
		fields: isRecord(fields) ? fields : {},
		raw: json.optionalString('rawMetadata') ?? ''
	};
}
