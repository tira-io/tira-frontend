/** `Task` (`components.schemas.Task`) of the legacy API, as returned by E6 and E7. */
import type { Task } from '../../model.ts';
import { JsonObject } from '../../internal/json.ts';
import { httpUrlOrUndefined, yearOrUndefined } from '../../internal/normalize.ts';
import { toSubmissionOptions } from './submission-options.ts';

/** The fields the frontend uses. */
export interface LegacyTaskDto {
	readonly task_id: string;
	readonly task_name: string;
	readonly task_description?: string;
	readonly organizer?: string;
	readonly organizer_id?: string;
	readonly web?: string;
	readonly year?: string | number;
	readonly featured?: boolean;
	readonly is_ir_task?: boolean;
	readonly dataset_count?: number;
	readonly software_count?: number;
	/** How to submit; not in the schema of E6/E7 and read leniently (`submission-options.ts`). */
	readonly submission_tabs?: unknown;
	readonly upload_form_fields?: unknown;
	readonly hide_upload_via_cli?: unknown;
}

export function decodeLegacyTask(value: unknown, path: string): LegacyTaskDto {
	const json = JsonObject.from(value, path);
	const year = json.raw('year');
	return {
		task_id: json.nonEmptyString('task_id'),
		task_name: json.nonEmptyString('task_name'),
		task_description: json.optionalString('task_description'),
		organizer: json.optionalNonEmptyString('organizer'),
		organizer_id: json.optionalNonEmptyString('organizer_id'),
		web: json.optionalString('web'),
		// Not in the schema of E6/E7, but part of the task model (`V1TaskLegacy.year`).
		year: typeof year === 'string' || typeof year === 'number' ? year : undefined,
		featured: json.optionalBoolean('featured'),
		is_ir_task: json.optionalBoolean('is_ir_task'),
		dataset_count: json.optionalCount('dataset_count'),
		software_count: json.optionalCount('software_count'),
		submission_tabs: json.raw('submission_tabs'),
		upload_form_fields: json.raw('upload_form_fields'),
		hide_upload_via_cli: json.raw('hide_upload_via_cli')
	};
}

export function toTask(dto: LegacyTaskDto): Task {
	const organizerId = dto.organizer_id ?? dto.organizer;
	return {
		id: dto.task_id,
		name: dto.task_name,
		description: dto.task_description?.trim() ?? '',
		type: dto.is_ir_task ? 'ir' : 'standard',
		organizer: organizerId ? { id: organizerId, name: dto.organizer ?? organizerId } : undefined,
		website: httpUrlOrUndefined(dto.web),
		year: yearOrUndefined(dto.year),
		featured: dto.featured ?? false,
		datasetCount: dto.dataset_count,
		submissionCount: dto.software_count,
		submissionOptions: toSubmissionOptions(dto)
	};
}
