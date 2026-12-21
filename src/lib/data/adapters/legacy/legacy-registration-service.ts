/**
 * `RegistrationService` for the current TIRA API.
 *
 * Quirks handled here, besides those of `write-client.ts`:
 * - The free team names (E8) only matter on a task with `restrict_groups`: there, the user has to
 *   pick one of them, and none left means registration is closed. On other tasks the old form
 *   ignores the list and any name can be entered, so the options are only right with the task (E7).
 * - E8 is public and E9 has no login check (S6): a guest's registration creates a team without an
 *   owner. The adapter asks `/api/role` first and refuses guests without sending anything.
 * - E9's `vm_id` path segment is ignored by the backend (M5); like the old frontend, the literal
 *   `vm` is sent. E9 is a plain Django view, so it needs the CSRF token.
 * - The body is the old form's: the team name goes into `group` and also into `username` (the
 *   backend stores it as the registration's name; the user comes from the session), and the
 *   members are one string, one per line (`team`; the specification's array would make the backend
 *   fail on `sanitize_text`).
 * - The backend slugifies the team name (`My Team_1` becomes `my-team-1`); the created team is
 *   `context.vm_id`, not the name that was sent.
 * - Errors are HTTP 200 with `status: 1` and a message ("A team with name … already exists", or the
 *   raw exception text). A name a restricted task does not allow is reported as forbidden. If the
 *   backend fails after storing the registration (e.g. while creating the Discourse group), the
 *   registration stays; the message is the backend's.
 * - `user_vms_for_task` in the answer only lists the new team, not other teams of the user.
 */
import { DataSourceError } from '../../errors.ts';
import { expandPath, type ApiOptions, type JsonResponse } from '../../internal/http.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import type { RegistrationResult, TeamRegistration } from '../../model.ts';
import type { RegistrationService } from '../../registration-service.ts';
import { decodeEnvelope } from './envelope.ts';
import { createLegacyWriteClient } from './write-client.ts';

/** The endpoints this adapter uses, written exactly as in the specification. */
const LEGACY_REGISTRATION_ENDPOINTS = {
	/** E3 */ role: '/api/role',
	/** E7 */ task: '/api/task/{task_id}',
	/** E8 */ registrationForm: '/api/registration_formular/{task_id}',
	/** E9: `vm_id` is ignored by the backend (M5); the old frontend sends `vm`. */
	addRegistration: '/api/registration/add_registration/{vm_id}/{task_id}'
} as const;

/** What the old frontend sends as the unused `vm_id` of E9. */
const IGNORED_VM_ID = 'vm';

/** Roles of `/api/role` and `context.role` that are not a signed-in user. */
const SIGNED_OUT_ROLES = new Set(['guest', 'forbidden']);

export function createLegacyRegistrationService(options: ApiOptions): RegistrationService {
	const { http, protectedHttp, checked, successEnvelope } = createLegacyWriteClient(options);

	/** The context of a task-scoped legacy response; an unknown task is `not-found`. */
	function taskContext(response: JsonResponse): JsonObject {
		const envelope = decodeEnvelope(checked(response).body, response.label);
		if (envelope.failed && envelope.message && /does not exist/i.test(envelope.message)) {
			throw new DataSourceError('not-found', `${response.label}: the task does not exist`, {
				status: response.status
			});
		}
		if (envelope.failed || !envelope.context) {
			throw new DataSourceError(
				'server',
				`${response.label}: ${envelope.message ?? 'the backend reported a failure'}`,
				{ status: response.status }
			);
		}
		return envelope.context;
	}

	function assertSignedIn(role: string | undefined, label: string): void {
		if (role === undefined || SIGNED_OUT_ROLES.has(role)) {
			throw new DataSourceError('unauthorized', `${label}: sign in to register a team`);
		}
	}

	return {
		async getRegistrationOptions(taskId) {
			const [task, form] = await Promise.all([
				http.get(expandPath(LEGACY_REGISTRATION_ENDPOINTS.task, { task_id: taskId })),
				http.get(expandPath(LEGACY_REGISTRATION_ENDPOINTS.registrationForm, { task_id: taskId }))
			]);
			const taskData = taskContext(task);
			assertSignedIn(taskData.optionalString('role'), task.label);
			const restricted = taskData.optionalObject('task')?.optionalBoolean('restrict_groups');
			const names = taskContext(form).nonEmptyStrings('remaining_team_names');

			// Like the old form: the free names only matter if the task restricts the names. With none
			// left, registration is closed.
			if (restricted !== true) return { restricted: false, suggestedTeamNames: [] };
			return { restricted: true, suggestedTeamNames: names };
		},

		async registerTeam(taskId, registration) {
			if (!/[\p{L}\p{N}]/u.test(registration.teamName)) {
				throw new DataSourceError(
					'invalid-data',
					`"${registration.teamName}" is not a team name: it needs letters or digits`
				);
			}
			// E9 does not check the login itself (S6), so a guest must never reach it.
			const role = await http.get(LEGACY_REGISTRATION_ENDPOINTS.role);
			assertSignedIn(
				JsonObject.from(checked(role).body, role.label).optionalString('role'),
				role.label
			);

			const path = expandPath(LEGACY_REGISTRATION_ENDPOINTS.addRegistration, {
				vm_id: IGNORED_VM_ID,
				task_id: taskId
			});
			const response = await protectedHttp.post(path, { body: registrationBody(registration) });
			const envelope = decodeEnvelope(checked(response).body, response.label);
			if (
				envelope.failed &&
				envelope.message &&
				/team name is not allowed/i.test(envelope.message)
			) {
				throw new DataSourceError('forbidden', `${response.label}: ${envelope.message}`, {
					status: response.status
				});
			}
			const { envelope: success, label } = successEnvelope(response);
			if (!success.context) {
				throw new DataSourceError('invalid-response', `${label}: the response has no context`);
			}
			return toResult(success.context);
		}
	};
}

/** The body the old registration form sends (`RegisterForm.vue`). */
function registrationBody(registration: TeamRegistration): Record<string, string> {
	const teamName = registration.teamName.trim();
	return {
		group: teamName,
		username: teamName,
		email: registration.email.trim(),
		affiliation: registration.affiliation,
		country: registration.country,
		employment: registration.employment,
		participation: registration.participation,
		instructorName: registration.instructorName,
		instructorEmail: registration.instructorEmail.trim(),
		questions: registration.questions,
		team: registration.members
			.map((member) => member.trim())
			.filter(Boolean)
			.join('\n')
	};
}

function toResult(context: JsonObject): RegistrationResult {
	const teamId = context.nonEmptyString('vm_id');
	const teamIds = context.nonEmptyStrings('user_vms_for_task');
	const group = context.optionalObject('created_group');
	return {
		teamId,
		teamIds: teamIds.includes(teamId) ? teamIds : [...teamIds, teamId],
		inviteUrl: httpUrlOrUndefined(group?.optionalString('invite_link')),
		teamUrl: httpUrlOrUndefined(group?.optionalString('group_link'))
	};
}
