import type { RegistrationOptions, RegistrationResult, TaskId, TeamRegistration } from './model.ts';

/**
 * Registering a team for a task, the step the Submit button offers when `SubmitAccess` is
 * `register` (or when a user wants a team of their own on an open task).
 *
 * Acts for the signed-in user. Every method rejects with a `DataSourceError`: `unauthorized` for
 * guests, `forbidden` if the task does not accept the team, `server` with the backend's message
 * otherwise (e.g. "the team name is taken"). Call it from event handlers and show the error next
 * to the form.
 *
 * Implemented once per backend (legacy API, v1 API, demo), selected with `getRegistrationService()`.
 */
export interface RegistrationService {
	/** What the form offers. Only reads. */
	getRegistrationOptions(taskId: TaskId): Promise<RegistrationOptions>;

	/** Registers the team and makes the user its member. Not idempotent: call it once per submit. */
	registerTeam(taskId: TaskId, registration: TeamRegistration): Promise<RegistrationResult>;
}
