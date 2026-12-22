import { describe, expect, it } from 'vitest';
import type { SubmissionOptions } from '#lib/data/model.ts';
import { DEFAULT_SUBMISSION_OPTIONS } from '#lib/data/submission-options.ts';
import { completionOf, stepsFor, type SubmissionMethod, type SubmissionType } from './flow.ts';

const screens = (
	type?: SubmissionType,
	method?: SubmissionMethod,
	options: Partial<SubmissionOptions> = {}
) =>
	stepsFor(type, method, { ...DEFAULT_SUBMISSION_OPTIONS, ...options }).map(({ screen }) => screen);

describe('stepsFor', () => {
	it('has no steps before a type is chosen', () => {
		expect(screens()).toEqual([]);
	});

	it('ends software, but not uploaded runs, with the optional model step', () => {
		expect(screens('docker').at(-1)).toBe('model');
		expect(screens('code', 'ci').at(-1)).toBe('model');
		expect(screens('runs', 'ui').at(-1)).toBe('runs-files');
		expect(screens('runs', 'cli').at(-1)).toBe('runs-cli');
	});

	it('leaves out the model step if the task accepts no models', () => {
		expect(screens('docker', undefined, { channels: ['docker'] }).at(-1)).toBe('docker-push');
	});

	it('asks for an upload group or for a description of the run', () => {
		expect(screens('runs', 'ui')).toEqual(['runs-method', 'runs-group', 'runs-files']);
		expect(screens('runs', 'ui', { runUpload: 'described' })).toEqual([
			'runs-method',
			'runs-describe',
			'runs-files'
		]);
	});

	it('does not ask how to upload if the organizers only want uploads on the website', () => {
		expect(screens('runs', 'ui', { uploadOnWebsiteOnly: true })).toEqual([
			'runs-group',
			'runs-files'
		]);
	});
});

describe('completionOf', () => {
	it('only claims success for what the wizard sent itself', () => {
		expect(completionOf('runs', 'ui')).toMatchObject({ kind: 'success', title: 'Run uploaded' });
		expect(completionOf('runs', 'cli').kind).toBe('info');
		expect(completionOf('docker').kind).toBe('info');
		expect(completionOf('code', 'local').description).toContain('Once the command has finished');
		expect(completionOf('code', 'ci').description).toContain('Once the workflow has finished');
	});
});
