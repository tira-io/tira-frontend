/**
 * Which teams a user can submit as, for backends that only report the teams registered for a task
 * (legacy API, demo). The v1 API decides this in the backend instead.
 */
import type { SubmitAccess } from '../../submission-service.ts';

/**
 * The rule of the old frontend (`vm_id()` in utils.ts): the teams the backend allows for the task;
 * without one, the user's own `<username>-default` team, unless the task only accepts registered
 * teams (`require_groups` or `restrict_groups`).
 *
 * Known backend flaw: a registration on an open task adds its team to `allowed_task_teams`. Once
 * that list is not empty, a task with `require_registration` refuses the default team with HTTP
 * 405, although this rule still offers it.
 */
export function submitAccess(
	userId: string,
	teamIds: readonly string[],
	registrationRequired: boolean
): SubmitAccess {
	const [first, ...rest] = teamIds;
	if (first !== undefined) return { kind: 'teams', userId, teamIds: [first, ...rest] };
	if (registrationRequired) return { kind: 'register', userId };
	return { kind: 'teams', userId, teamIds: [`${userId}-default`] };
}
