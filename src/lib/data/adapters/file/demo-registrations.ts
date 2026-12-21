/**
 * The teams the demo user registered, by task, shared by the demo services: the registration
 * service adds them, the submission service offers them on tasks that require a registration.
 * Kept in memory until the page reloads.
 */
const registrations = new Map<string, string[]>();

export function registeredTeams(taskId: string): readonly string[] {
	return registrations.get(taskId) ?? [];
}

export function addRegistration(taskId: string, teamId: string): readonly string[] {
	const teams = [...registeredTeams(taskId), teamId];
	registrations.set(taskId, teams);
	return teams;
}

/** For tests: forgets every registration. */
export function clearRegistrations(): void {
	registrations.clear();
}
