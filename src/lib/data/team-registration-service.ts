import type { TeamDetails, TeamId } from './model.ts';

/**
 * What a team gave when it registered, which its members can change. Every method rejects with a
 * `DataSourceError`: `unauthorized` for guests, `not-found` for a team that is not the user's,
 * `invalid-data` with the backend's message for input it refuses.
 *
 * Implemented once per backend (v1 API, demo), selected with `getTeamRegistrationService()`.
 */
export interface TeamRegistrationService {
	get(teamId: TeamId): Promise<TeamDetails>;

	/** Saves the details, except the ID, and returns what is stored afterwards. */
	update(teamId: TeamId, details: Omit<TeamDetails, 'id'>): Promise<TeamDetails>;
}
