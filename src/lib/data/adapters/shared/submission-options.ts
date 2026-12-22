/**
 * `submissionOptions` of a task as JSON, the same in data files and in the v1 API (proposal,
 * `docs/v1-submission-api-proposal.md`). Every property is optional; what is missing is as if the
 * organizers had configured nothing.
 *
 * ```json
 * { "channels": ["runs"], "runUpload": "described", "uploadOnWebsiteOnly": true,
 *   "runFields": [{ "name": "run_id", "label": "Run ID", "type": "text", "maxLength": 19 }] }
 * ```
 */
import { DataSourceError, type DataSourceErrorKind } from '../../errors.ts';
import { JsonObject } from '../../internal/json.ts';
import {
	RUN_UPLOAD_MODES,
	SUBMISSION_CHANNELS,
	UPLOAD_FIELD_TYPES,
	type SubmissionOptions,
	type UploadField
} from '../../model.ts';
import { DEFAULT_RUN_FIELDS, DEFAULT_SUBMISSION_OPTIONS } from '../../submission-options.ts';

export function decodeSubmissionOptions(
	json: JsonObject,
	errorKind: DataSourceErrorKind = 'invalid-response'
): SubmissionOptions {
	const oneOf = <T extends string>(value: unknown, path: string, known: readonly T[]): T => {
		if (known.includes(value as T)) return value as T;
		throw new DataSourceError(
			errorKind,
			`${path}: expected one of ${known.join(', ')}, got ${JSON.stringify(value) ?? 'nothing'}`
		);
	};
	const field = (value: unknown, path: string): UploadField => {
		const item = JsonObject.from(value, path, errorKind);
		const type = item.has('type')
			? oneOf(item.raw('type'), `${path}.type`, UPLOAD_FIELD_TYPES)
			: 'text';
		const name = item.nonEmptyString('name');
		const options = item.has('options')
			? item.array('options', (option, optionPath) => {
					const entry = JsonObject.from(option, optionPath, errorKind);
					const id = entry.nonEmptyString('value');
					return { value: id, label: entry.optionalNonEmptyString('label') ?? id };
				})
			: undefined;
		if (type === 'select' && !options?.length) {
			throw new DataSourceError(errorKind, `${path}.options: a select needs options`);
		}
		return {
			name,
			label: item.optionalNonEmptyString('label') ?? name,
			type,
			...(type === 'select' ? { options } : {}),
			required: item.optionalBoolean('required') ?? true,
			minLength: item.optionalCount('minLength'),
			maxLength: item.optionalCount('maxLength')
		};
	};

	const channels = json.has('channels')
		? json.array('channels', (value, path) => oneOf(value, path, SUBMISSION_CHANNELS))
		: DEFAULT_SUBMISSION_OPTIONS.channels;
	const runUpload = json.has('runUpload')
		? oneOf(json.raw('runUpload'), `${json.path}.runUpload`, RUN_UPLOAD_MODES)
		: DEFAULT_SUBMISSION_OPTIONS.runUpload;
	const runFields = json.has('runFields') ? json.array('runFields', field) : [];
	return {
		channels: SUBMISSION_CHANNELS.filter((channel) => channels.includes(channel)),
		runUpload,
		runFields: runUpload === 'described' && runFields.length === 0 ? DEFAULT_RUN_FIELDS : runFields,
		uploadOnWebsiteOnly: json.optionalBoolean('uploadOnWebsiteOnly') ?? false
	};
}
