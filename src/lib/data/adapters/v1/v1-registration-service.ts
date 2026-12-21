/**
 * `RegistrationService` for the planned TIRA 1.0 REST API.
 *
 * The target specification has `POST /v1/tasks/{taskId}/registrations` (V24), but without a request
 * schema, admin-only, and with the task taken from the body. This adapter calls it with the body
 * and answer proposed in `docs/v1-proposal/registration-and-claims.md` (G2), and proposes the
 * form's options (G1). They fix the legacy flaws: the backend refuses guests with 401 (S6), there is
 * no placeholder path segment (M5), a taken name is 409, and the created team is in the answer.
 *
 * Until the backend implements them, this service only works against a mock of the proposal.
 */
import { DataSourceError } from '../../errors.ts';
import {
	assertOk,
	createHttpClient,
	expandPath,
	type ApiOptions,
	type JsonResponse
} from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import type { RegistrationResult, TeamRegistration } from '../../model.ts';
import type { RegistrationService } from '../../registration-service.ts';
import { v1CsrfToken } from './csrf.ts';
import { problemMessage } from './problem.ts';

/** The endpoints this adapter uses, written as in the specification or the proposal. */
const V1_REGISTRATION_ENDPOINTS = {
	/** PROPOSAL G1: the team names the form offers; 403 if registration is closed (replaces E8). */
	options: '/v1/tasks/{taskId}/registration-options',
	/** V24, with the request and answer of PROPOSAL G2 (replaces E9). */
	registrations: '/v1/tasks/{taskId}/registrations'
} as const;

export function createV1RegistrationService({ baseUrl, fetch }: ApiOptions): RegistrationService {
	const csrfToken = v1CsrfToken(createHttpClient({ baseUrl, fetch, credentials: 'include' }));
	const http = createHttpClient({ baseUrl, fetch, credentials: 'include', csrfToken });

	return {
		async getRegistrationOptions(taskId) {
			const response = checked(
				await http.get(expandPath(V1_REGISTRATION_ENDPOINTS.options, { taskId }))
			);
			const body = JsonObject.from(response.body, response.label);
			return {
				restricted: body.optionalBoolean('restricted') === true,
				suggestedTeamNames: body.nonEmptyStrings('teamNames')
			};
		},

		async registerTeam(taskId, registration) {
			if (!/[\p{L}\p{N}]/u.test(registration.teamName)) {
				throw new DataSourceError(
					'invalid-data',
					`"${registration.teamName}" is not a team name: it needs letters or digits`
				);
			}
			const response = checked(
				await http.post(expandPath(V1_REGISTRATION_ENDPOINTS.registrations, { taskId }), {
					body: registrationBody(registration)
				})
			);
			return toResult(JsonObject.from(response.body, response.label));
		}
	};
}

/**
 * A refusal the user can act on (409 the name is taken, 422 a field is invalid) is `server` with
 * the problem's detail, as the interface promises; everything else maps by status.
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

function registrationBody(registration: TeamRegistration): Record<string, unknown> {
	return {
		teamName: registration.teamName.trim(),
		email: registration.email.trim(),
		affiliation: registration.affiliation,
		country: registration.country,
		employment: registration.employment,
		participation: registration.participation,
		instructorName: registration.instructorName,
		instructorEmail: registration.instructorEmail.trim(),
		questions: registration.questions,
		members: registration.members.map((member) => member.trim()).filter(Boolean)
	};
}

function toResult(json: JsonObject): RegistrationResult {
	const registration = json.object('registration');
	const teamId = registration.nonEmptyString('teamId');
	const teamIds = json.nonEmptyStrings('teamIds');
	return {
		teamId,
		teamIds: teamIds.includes(teamId) ? teamIds : [...teamIds, teamId],
		inviteUrl: httpUrlOrUndefined(registration.optionalString('inviteUrl')),
		teamUrl: httpUrlOrUndefined(registration.optionalString('teamUrl'))
	};
}
