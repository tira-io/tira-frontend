import { describe, expect, it } from 'vitest';
import { DEFAULT_RUN_FIELDS } from '../../submission-options.ts';
import { toSubmissionOptions } from './submission-options.ts';

const SIMPLIFIED = 'upload-submission-simplified';
const fieldsOf = (upload_form_fields: unknown) =>
	toSubmissionOptions({ submission_tabs: [SIMPLIFIED], upload_form_fields })?.runFields;

describe('toSubmissionOptions', () => {
	it.each([
		[{}],
		[{ submission_tabs: null, upload_form_fields: null, hide_upload_via_cli: false }],
		[{ submission_tabs: [] }],
		[{ submission_tabs: ['fax'] }],
		[{ submission_tabs: 'code-submission' }]
	])('is absent if nothing readable is configured: %j', (settings) => {
		expect(toSubmissionOptions(settings)).toBeUndefined();
	});

	it('maps the tabs to what participants can hand in', () => {
		expect(
			toSubmissionOptions({
				submission_tabs: ['upload-models', 'docker-submission', 'upload-submission']
			})
		).toEqual({
			channels: ['docker', 'runs', 'models'],
			runUpload: 'grouped',
			runFields: [],
			uploadOnWebsiteOnly: false
		});
	});

	it('describes each run in the simplified upload, unless upload groups are allowed as well', () => {
		expect(toSubmissionOptions({ submission_tabs: [SIMPLIFIED, 'code-submission'] })).toEqual({
			channels: ['code', 'runs'],
			runUpload: 'described',
			runFields: DEFAULT_RUN_FIELDS,
			uploadOnWebsiteOnly: false
		});
		expect(
			toSubmissionOptions({ submission_tabs: [SIMPLIFIED, 'upload-submission'] })?.runUpload
		).toBe('grouped');
	});

	it('keeps everything allowed if only the upload with the client is hidden', () => {
		expect(toSubmissionOptions({ hide_upload_via_cli: true })).toEqual({
			channels: ['code', 'docker', 'runs', 'models'],
			runUpload: 'grouped',
			runFields: [],
			uploadOnWebsiteOnly: true
		});
	});

	// The configuration of the live task `ntcir-tot`, shortened.
	it('reads the configured fields with the limits of the old form', () => {
		expect(
			fieldsOf([
				{ name: 'run_id', display_name: 'Run ID', type: 'text' },
				{
					name: 'team',
					display_name: 'Team',
					type: 'select',
					options: [{ id: 'webis', display_value: 'webis' }]
				},
				{ name: 'description', display_name: 'Description', type: 'textarea' },
				{ name: 'code', display_name: 'Code', type: 'url', required: false },
				{ name: 'pages', display_name: 'Pages', type: 'integer' }
			])
		).toEqual([
			...DEFAULT_RUN_FIELDS,
			{
				name: 'team',
				label: 'Team',
				type: 'select',
				options: [{ value: 'webis', label: 'webis' }],
				required: true
			},
			{ name: 'code', label: 'Code', type: 'url', required: false },
			{ name: 'pages', label: 'Pages', type: 'text', required: true }
		]);
	});

	it('has no limits for an optional field', () => {
		expect(
			fieldsOf([{ name: 'url', display_name: 'Link', type: 'text', required: false }])
		).toEqual([
			...DEFAULT_RUN_FIELDS,
			{ name: 'url', label: 'Link', type: 'text', required: false }
		]);
	});

	it('always asks for the name and the description, before the fields of the task', () => {
		expect(
			fieldsOf([
				{
					name: 'priority',
					display_name: 'Priority',
					type: 'select',
					options: [{ id: '1', display_value: '1 (High)' }]
				}
			])?.map(({ name }) => name)
		).toEqual(['run_id', 'description', 'priority']);
	});

	it('leaves out fields that cannot be shown and keeps the first of the same name', () => {
		expect(
			fieldsOf([
				null,
				{ name: 'a' },
				{ name: 'b', display_name: 'B', type: 'select' },
				{ name: 'c', display_name: 'C', type: 'select', options: [{ id: '', display_value: 'x' }] },
				{ name: 'd', display_name: 'First', type: 'text' },
				{ name: 'd', display_name: 'Second', type: 'text' }
			])
		).toEqual([...DEFAULT_RUN_FIELDS, { name: 'd', label: 'First', type: 'text', required: true }]);
		expect(fieldsOf([{ name: 'a' }])).toEqual(DEFAULT_RUN_FIELDS);
		expect(fieldsOf('text')).toEqual(DEFAULT_RUN_FIELDS);
	});
});
