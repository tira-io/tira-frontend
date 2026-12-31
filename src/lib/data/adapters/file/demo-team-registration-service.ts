/**
 * `TeamRegistrationService` for the file data source: the details are kept in memory until the
 * page reloads. Every team starts with a registration that only has its ID.
 */
import type { TeamDetails } from '../../model.ts';
import type { TeamRegistrationService } from '../../team-registration-service.ts';

export function createDemoTeamRegistrationService(): TeamRegistrationService {
	const stored = new Map<string, TeamDetails>();
	const empty = (id: string): TeamDetails => ({
		id,
		name: id,
		email: '',
		affiliation: '',
		country: '',
		employment: '',
		participation: '',
		instructorName: '',
		instructorEmail: '',
		questions: '',
		members: ''
	});

	return {
		async get(teamId) {
			return stored.get(teamId) ?? empty(teamId);
		},

		async update(teamId, details) {
			const saved = { ...details, id: teamId };
			stored.set(teamId, saved);
			return saved;
		}
	};
}
