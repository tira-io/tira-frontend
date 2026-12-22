/** `V1Task` (`components.schemas.V1Task`): `oneOf` `V1BaseTask` / `V1IRTask`, discriminated by `type`. */
import type { SubmissionOptions, Task } from '../../model.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined, yearOrUndefined } from '../../internal/normalize.ts';
import { decodeSubmissionOptions } from '../shared/submission-options.ts';

export interface V1TaskDto {
	readonly id: string;
	readonly name: string;
	readonly description?: string;
	readonly organizer?: { readonly id: string; readonly name?: string };
	readonly website?: string;
	readonly year?: string;
	/** Discriminator: `basetask` or `irtask`. */
	readonly type?: string;
	/** PROPOSAL P7 (`docs/v1-submission-api-proposal.md`). */
	readonly submissionOptions?: SubmissionOptions;
}

export function decodeV1Task(value: unknown, path: string): V1TaskDto {
	const json = JsonObject.from(value, path);
	const organizer = json.optionalObject('organizer');
	return {
		id: json.nonEmptyString('id'),
		name: json.nonEmptyString('name'),
		description: json.optionalString('description'),
		organizer: organizer && {
			id: organizer.nonEmptyString('id'),
			name: organizer.optionalNonEmptyString('name')
		},
		website: json.optionalString('website'),
		year: json.optionalString('year'),
		type: json.optionalString('type'),
		submissionOptions: json.has('submissionOptions')
			? decodeSubmissionOptions(json.object('submissionOptions'))
			: undefined
	};
}

/**
 * The v1 task has no `featured` flag and no counts. Counts are filled in by the data source;
 * `featured` is `false` until the API offers it.
 */
export function toTask(dto: V1TaskDto, counts: { datasetCount?: number } = {}): Task {
	return {
		id: dto.id,
		name: dto.name,
		description: dto.description?.trim() ?? '',
		type: dto.type?.toLowerCase() === 'irtask' ? 'ir' : 'standard',
		organizer: dto.organizer && {
			id: dto.organizer.id,
			name: dto.organizer.name ?? dto.organizer.id
		},
		website: httpUrlOrUndefined(dto.website),
		year: yearOrUndefined(dto.year),
		featured: false,
		datasetCount: counts.datasetCount,
		submissionOptions: dto.submissionOptions
	};
}
