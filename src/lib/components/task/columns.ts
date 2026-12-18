import type { Task } from '#lib/data/index.ts';
import type { Column } from '../table/types.ts';

/**
 * A column of counts, left out if a task lacks its count. While loading, `expected` decides
 * whether the source normally has it.
 */
export function countColumn(
	tasks: readonly Task[] | undefined,
	expected: boolean,
	{ id, label, count }: { id: string; label: string; count: (task: Task) => number | undefined }
): Column<Task>[] {
	const isShown = tasks ? tasks.every((task) => count(task) !== undefined) : expected;
	return isShown ? [{ id, label, type: 'number', value: (task) => count(task) ?? 0 }] : [];
}
