/**
 * How a task lets participants submit, from its `submission_tabs`, `upload_form_fields` and
 * `hide_upload_via_cli` (E6, E7), with the rules of the old frontend:
 *
 * - No tabs, or none the backend knows, means all of them except the simplified upload.
 * - The simplified upload describes each run with a form; the other one keeps runs in upload groups.
 *   A task with both gets the groups, because they can do more.
 * - Fields without a name, label or type, and selects without valid options, are left out; without
 *   any field left, the form asks for the name and the description of the run.
 * - A `run_id` has 3 to 19 characters and a `description` at least 3, unless the field is optional.
 *
 * Organizers enter these settings as free JSON, so a mistake there must not hide the task: whatever
 * cannot be read counts as not configured.
 */
import { isRecord } from '../../internal/json.ts';
import {
	SUBMISSION_CHANNELS,
	UPLOAD_FIELD_TYPES,
	type SubmissionChannel,
	type SubmissionOptions,
	type UploadField,
	type UploadFieldType
} from '../../model.ts';
import { DEFAULT_RUN_FIELDS, DEFAULT_SUBMISSION_OPTIONS } from '../../submission-options.ts';

/** `SUPPORTED_SUBMISSION_TABS` of the backend. */
const CHANNEL_OF_TAB: ReadonlyMap<unknown, SubmissionChannel> = new Map([
	['code-submission', 'code'],
	['docker-submission', 'docker'],
	['upload-submission', 'runs'],
	['upload-submission-simplified', 'runs'],
	['upload-models', 'models']
]);

const LENGTHS: Readonly<Record<string, Pick<UploadField, 'minLength' | 'maxLength'>>> = {
	run_id: { minLength: 3, maxLength: 19 },
	description: { minLength: 3 }
};

export interface LegacySubmissionSettings {
	readonly submission_tabs?: unknown;
	readonly upload_form_fields?: unknown;
	readonly hide_upload_via_cli?: unknown;
}

/** `undefined` if the organizers configured nothing that matters to participants. */
export function toSubmissionOptions(
	settings: LegacySubmissionSettings
): SubmissionOptions | undefined {
	const tabs = Array.isArray(settings.submission_tabs) ? settings.submission_tabs : [];
	const allowed = new Set(tabs.map((tab) => CHANNEL_OF_TAB.get(tab)));
	allowed.delete(undefined);
	const uploadOnWebsiteOnly = settings.hide_upload_via_cli === true;
	if (allowed.size === 0 && !uploadOnWebsiteOnly) return undefined;

	const described =
		tabs.includes('upload-submission-simplified') && !tabs.includes('upload-submission');
	return {
		channels:
			allowed.size === 0
				? DEFAULT_SUBMISSION_OPTIONS.channels
				: SUBMISSION_CHANNELS.filter((channel) => allowed.has(channel)),
		runUpload: described ? 'described' : 'grouped',
		// The old frontend shows the configured fields in the simplified upload only.
		runFields: described ? toUploadFields(settings.upload_form_fields) : [],
		uploadOnWebsiteOnly
	};
}

/** As in the old form, the name and the description of a run are always asked; the task adds fields to them. */
function toUploadFields(value: unknown): readonly UploadField[] {
	const asked = new Set(DEFAULT_RUN_FIELDS.map(({ name }) => name));
	const fields = (Array.isArray(value) ? value.flatMap(toUploadField) : []).filter(
		({ name }) => !asked.has(name)
	);
	// The name is the key of the answer, so a repeated one could not be answered twice.
	const unique = [...new Map(fields.toReversed().map((field) => [field.name, field])).values()];
	return [...DEFAULT_RUN_FIELDS, ...unique.toReversed()];
}

function toUploadField(value: unknown): UploadField[] {
	if (!isRecord(value)) return [];
	const { name, display_name: label, type } = value;
	if (!isText(name) || typeof label !== 'string' || typeof type !== 'string') return [];
	const options = type === 'select' ? toOptions(value.options) : undefined;
	if (type === 'select' && !options) return [];
	const required = value.required !== false;
	return [
		{
			name,
			label: label.trim() || name,
			type: UPLOAD_FIELD_TYPES.includes(type as UploadFieldType)
				? (type as UploadFieldType)
				: 'text',
			...(options ? { options } : {}),
			required,
			...(required && !options ? LENGTHS[name] : {})
		}
	];
}

/** `undefined` unless every option has an ID and a label. */
function toOptions(value: unknown): UploadField['options'] {
	if (!Array.isArray(value) || value.length === 0) return undefined;
	const options = value.flatMap((option) =>
		isRecord(option) && isText(option.id) && isText(option.display_value)
			? [{ value: option.id, label: option.display_value }]
			: []
	);
	return options.length === value.length ? options : undefined;
}

const isText = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
