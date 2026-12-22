import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import { JsonObject } from '../../internal/json.ts';
import { DEFAULT_RUN_FIELDS, DEFAULT_SUBMISSION_OPTIONS } from '../../submission-options.ts';
import { decodeSubmissionOptions } from './submission-options.ts';

const decode = (value: unknown) => decodeSubmissionOptions(JsonObject.from(value, 'task.options'));

describe('decodeSubmissionOptions', () => {
	it('is the default if nothing is configured', () => {
		expect(decode({})).toEqual(DEFAULT_SUBMISSION_OPTIONS);
	});

	it('reads channels in a fixed order, the upload mode and the form', () => {
		expect(
			decode({
				channels: ['runs', 'code'],
				runUpload: 'described',
				uploadOnWebsiteOnly: true,
				runFields: [
					{ name: 'run_id', label: 'Run ID', minLength: 3, maxLength: 19 },
					{
						name: 'track',
						type: 'select',
						options: [{ value: 'a', label: 'Track A' }, { value: 'b' }]
					},
					{ name: 'code', type: 'url', required: false }
				]
			})
		).toEqual({
			channels: ['code', 'runs'],
			runUpload: 'described',
			uploadOnWebsiteOnly: true,
			runFields: [
				{
					name: 'run_id',
					label: 'Run ID',
					type: 'text',
					required: true,
					minLength: 3,
					maxLength: 19
				},
				{
					name: 'track',
					label: 'track',
					type: 'select',
					required: true,
					options: [
						{ value: 'a', label: 'Track A' },
						{ value: 'b', label: 'b' }
					]
				},
				{ name: 'code', label: 'code', type: 'url', required: false }
			]
		});
	});

	it('describes runs with the default form if the organizers configured none', () => {
		expect(decode({ runUpload: 'described' }).runFields).toEqual(DEFAULT_RUN_FIELDS);
	});

	it.each([
		[{ channels: ['fax'] }, 'task.options.channels[0]: expected one of code'],
		[{ runUpload: 'x' }, 'task.options.runUpload: expected one of grouped, described'],
		[{ runFields: [{ name: 'a', type: 'color' }] }, 'task.options.runFields[0].type'],
		[{ runFields: [{ name: 'a', type: 'select' }] }, 'a select needs options']
	])('refuses %j', (value, message) => {
		expect(() => decode(value)).toThrow(DataSourceError);
		expect(() => decode(value)).toThrow(message);
	});
});
