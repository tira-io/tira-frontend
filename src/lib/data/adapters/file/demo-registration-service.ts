/**
 * `RegistrationService` for the file data source: nothing leaves the browser. It lets the
 * registration form be developed and tried without a backend.
 *
 * Like the legacy backend, any free team name can be entered (no task of the data file restricts
 * them), the name becomes a slug (`My Team_1` → `my-team-1`), and a name is taken if a team of that
 * slug exists anywhere: the teams of the file's systems, the viewer's teams and earlier
 * registrations. Registrations are kept in memory until the page reloads (`demo-registrations.ts`),
 * and the demo submission service offers them on tasks that require a registration. The user is the `viewer`
 * of the data file, signed in as long as the demo session is.
 */
import { slugify } from '../../../slug.ts';
import { DataSourceError } from '../../errors.ts';
import type { RegistrationService } from '../../registration-service.ts';
import { addRegistration } from './demo-registrations.ts';
import { readSignedOut } from './demo-session-service.ts';
import type { Snapshot } from './snapshot.ts';

export function createDemoRegistrationService(snapshot: Snapshot): RegistrationService {
	const taskIds = new Set(snapshot.tasks.map((task) => task.id));
	const takenTeams = new Set([
		...snapshot.systems.map(({ system }) => system.team),
		...(snapshot.viewer?.teams ?? [])
	]);

	function assertAllowed(taskId: string): void {
		if (!snapshot.viewer || readSignedOut()) {
			throw new DataSourceError('unauthorized', 'Demo: sign in to register a team');
		}
		if (!taskIds.has(taskId)) {
			throw new DataSourceError('not-found', `Demo: the task ${taskId} does not exist`);
		}
	}

	return {
		async getRegistrationOptions(taskId) {
			assertAllowed(taskId);
			return { restricted: false, suggestedTeamNames: [] };
		},

		async registerTeam(taskId, registration) {
			assertAllowed(taskId);
			const teamId = slugify(registration.teamName.replaceAll('_', '-'));
			if (!teamId) {
				throw new DataSourceError(
					'invalid-data',
					`Demo: "${registration.teamName}" is not a team name: use latin letters or digits`
				);
			}
			if (takenTeams.has(teamId)) {
				throw new DataSourceError(
					'server',
					`Demo: a team with name '${teamId}' already exists. Please choose a different name or contact the organizers to add this team to this task`
				);
			}
			takenTeams.add(teamId);
			const teams = addRegistration(taskId, teamId);
			// On a task that requires a registration, only registered teams count.
			const viewerTeams = snapshot.registrationRequired.has(taskId)
				? []
				: (snapshot.viewer?.teams ?? []);
			return { teamId, teamIds: [...new Set([...viewerTeams, ...teams])] };
		}
	};
}
