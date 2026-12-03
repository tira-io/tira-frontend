/**
 * Who sees which part of the Admin area. These checks only shape the page; the backend checks
 * every request itself.
 */
import type { Task, Viewer } from '#lib/data/index.ts';

/** Admins of TIRA manage every task; organizers manage the tasks of their organizer. */
export function canAdministerTask(
	viewer: Viewer | undefined,
	task: Pick<Task, 'organizer'> | undefined
): boolean {
	if (viewer?.kind !== 'user' || !task) return false;
	if (viewer.admin) return true;
	return !!task.organizer && viewer.organizerOf.includes(task.organizer.id);
}

/** Organizers can create tasks for their organizers, admins for any organizer. */
export function canCreateTasks(viewer: Viewer | undefined): boolean {
	return viewer?.kind === 'user' && (viewer.admin || viewer.organizerOf.length > 0);
}

/**
 * Team software, executions and workers are only answered for admins; the backend refuses
 * organizers, so their sections are left out for them.
 */
export function isPlatformAdmin(viewer: Viewer | undefined): boolean {
	return viewer?.kind === 'user' && viewer.admin;
}
