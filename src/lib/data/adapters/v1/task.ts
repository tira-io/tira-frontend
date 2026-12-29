/** `tasks` resources of the v1 API. */
import type { Task } from '../../model.ts';
import { httpUrlOrUndefined } from '../../internal/normalize.ts';
import type { Resource } from './json-api.ts';

/**
 * The name of the organizer needs `include=organizer`. The API does not say whether a task is an IR
 * task, nor its year, counts and submission options; `v1-data-source.ts` adds them to a single task.
 */
export function toTask({ id, attributes, related }: Resource): Task {
	const organizer = related('organizer');
	return {
		id,
		name: attributes.nonEmptyString('name'),
		description: attributes.optionalString('synopsis')?.trim() ?? '',
		type: 'standard',
		organizer: organizer && {
			id: organizer.id,
			name: organizer.attributes?.optionalNonEmptyString('name') ?? organizer.id
		},
		website: httpUrlOrUndefined(attributes.optionalString('website')),
		featured: attributes.optionalBoolean('featured') ?? false
	};
}
