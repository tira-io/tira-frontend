import { describe, expect, it } from 'vitest';
import type { TeamSoftwareEntry } from '#lib/data/model.ts';
import { envKey, initialRunForm, mountKey, toRunRequest, validateRunForm } from './run-form.ts';

const software = (changes: Partial<TeamSoftwareEntry> = {}) => ({
	id: 'sw-1',
	reRanker: false,
	environmentVariables: [] as string[],
	mounts: [] as string[],
	...changes
});
const resources = [
	{ id: 'small-resources', label: 'Small' },
	{ id: 'large-resources', label: 'Large' }
];
const zip = (name = 'models.zip') => new File(['PK'], name);

describe('initialRunForm', () => {
	it('preselects the first resources and leaves every variable and mount empty', () => {
		expect(
			initialRunForm(
				software({ environmentVariables: ['API_KEY'], mounts: ['/models'] }),
				resources
			)
		).toEqual({
			resources: 'small-resources',
			datasetId: '',
			reRankingDatasetId: '',
			environment: { API_KEY: '' },
			mounts: { '/models': { choice: 'empty', runId: '' } }
		});
	});
});

describe('validateRunForm', () => {
	it('asks for the dataset, or for the runs to re-rank of a re-ranker', () => {
		const form = initialRunForm(software(), resources);
		expect(validateRunForm(form, software())).toEqual({
			datasetId: 'Choose the dataset to run your software on.'
		});
		expect(validateRunForm(form, software({ reRanker: true }))).toEqual({
			reRankingDatasetId: 'Choose which runs your software re-ranks.'
		});
	});

	it('requires every declared variable, without repeating the value', () => {
		const declared = software({ environmentVariables: ['API_KEY', 'MODEL'] });
		const form = { ...initialRunForm(declared, resources), datasetId: 'd' };
		form.environment = { API_KEY: 'secret-value', MODEL: '  ' };
		const errors = validateRunForm(form, declared);
		expect(errors).toEqual({ [envKey('MODEL')]: 'MODEL is required.' });
		expect(JSON.stringify(errors)).not.toContain('secret-value');
	});

	it('requires a run ID or a ZIP for the mounts that ask for one', () => {
		const declared = software({ mounts: ['/a', '/b', '/c', '/d'] });
		const form = { ...initialRunForm(declared, resources), datasetId: 'd' };
		form.mounts = {
			'/a': { choice: 'output-of', runId: ' ' },
			'/b': { choice: 'upload', runId: '', file: new File(['x'], 'models.tar') },
			'/c': { choice: 'upload', runId: '', file: zip('MODELS.ZIP') },
			'/d': { choice: 'empty', runId: '' }
		};
		expect(validateRunForm(form, declared)).toEqual({
			[mountKey('/a')]: 'Enter the ID of the run whose output is mounted as /a.',
			[mountKey('/b')]: 'Choose a .zip file with the content of /b.'
		});
	});

	it('asks for resources if there are none to preselect', () => {
		const form = { ...initialRunForm(software(), []), datasetId: 'd' };
		expect(validateRunForm(form, software())).toEqual({
			resources: 'Choose the resources for the run.'
		});
	});
});

describe('toRunRequest', () => {
	it('sends the dataset and resources of plain software', () => {
		const form = {
			...initialRunForm(software(), resources),
			datasetId: 'd',
			reRankingDatasetId: 'r'
		};
		expect(toRunRequest(form, software())).toEqual({
			softwareId: 'sw-1',
			datasetId: 'd',
			resources: 'small-resources'
		});
	});

	it('sends the runs to re-rank instead of a dataset for re-rankers', () => {
		const reRanker = software({ reRanker: true });
		const form = {
			...initialRunForm(reRanker, resources),
			datasetId: 'd',
			reRankingDatasetId: 'r'
		};
		expect(toRunRequest(form, reRanker)).toEqual({
			softwareId: 'sw-1',
			datasetId: '',
			resources: 'small-resources',
			reRankingDatasetId: 'r'
		});
	});

	it('sends the declared variables and mounts only', () => {
		const declared = software({ environmentVariables: ['API_KEY'], mounts: ['/a', '/b', '/c'] });
		const file = zip();
		const form = { ...initialRunForm(declared, resources), datasetId: 'd' };
		form.environment = { API_KEY: 'k', OTHER: 'dropped' };
		form.mounts = {
			'/a': { choice: 'output-of', runId: ' 2024-01-01-10-00-00 ' },
			'/b': { choice: 'upload', runId: '', file },
			'/c': { choice: 'empty', runId: '' },
			'/x': { choice: 'output-of', runId: 'dropped' }
		};
		expect(toRunRequest(form, declared)).toEqual({
			softwareId: 'sw-1',
			datasetId: 'd',
			resources: 'small-resources',
			environment: { API_KEY: 'k' },
			mounts: {
				'/a': { kind: 'output-of', runId: '2024-01-01-10-00-00' },
				'/b': { kind: 'upload', file },
				'/c': { kind: 'empty' }
			}
		});
	});
});
