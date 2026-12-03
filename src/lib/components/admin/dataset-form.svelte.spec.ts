import { describe, expect, it } from 'vitest';
import type { DatasetSettings } from '#lib/data/model.ts';
import { DatasetFormState } from './dataset-form.svelte.ts';

const existing: DatasetSettings = {
	id: 'news-20250101-test',
	name: 'News',
	taskId: 'news-task',
	split: 'test',
	description: 'Test data.',
	confidential: false,
	visibleToParticipants: true,
	leaderboardPublic: true,
	autoUnblindRuns: false,
	autoUnblindEvaluations: true,
	uploadName: 'run.txt',
	format: ['run.txt'],
	formatConfiguration: '',
	truthFormat: ['qrels.txt'],
	truthFormatConfiguration: '{"a": 1}',
	irDatasetsId: '',
	chatnoirId: '',
	irDatasetsImport: { image: '', command: '', truthCommand: '' },
	evaluator: {
		kind: 'trusted',
		evaluator: 'retrieval',
		measures: ['nDCG@10', 'RR'],
		additionalArgs: ''
	},
	evaluatorRepositoryId: '42',
	hasData: true
};

describe('DatasetFormState', () => {
	describe('creating a dataset', () => {
		it('makes test data confidential and training data public until chosen', () => {
			const form = new DatasetFormState('news-task');

			expect(form.confidential).toBe(true);
			form.split = 'training';
			expect(form.confidential).toBe(false);
			form.confidentialChoice = true;
			expect(form.confidential).toBe(true);
		});

		it('blocks the basics until the name gives an ID', () => {
			const form = new DatasetFormState('news-task');

			expect(form.blocker).toBe('Give the dataset a name to continue.');
			form.name = 'News 2025';
			expect(form.datasetId).toBe('news-2025');
			expect(form.next()).toBe(false);
			expect(form.step).toBe('data');
		});

		it('needs both Zenodo addresses, as full URLs', () => {
			const form = new DatasetFormState('news-task');
			form.name = 'News';
			form.next();
			form.origin = 'zenodo';

			expect(form.blocker).toBe('Enter both Zenodo addresses, or choose another source.');
			form.zenodoInputs.url = 'zenodo.org/inputs.zip';
			form.zenodoTruths.url = 'https://zenodo.org/truths.zip';
			expect(form.blocker).toBe('Fix the Zenodo addresses to continue.');
			form.zenodoInputs.url = 'https://zenodo.org/inputs.zip';
			expect(form.blocker).toBeUndefined();
			expect(form.toSource()).toEqual({
				kind: 'zenodo',
				inputs: { url: 'https://zenodo.org/inputs.zip', directory: '', renameTo: 'inputs.jsonl' },
				truths: { url: 'https://zenodo.org/truths.zip', directory: '', renameTo: 'labels.jsonl' }
			});
		});

		it('uploads the chosen files only when uploading is the source', () => {
			const form = new DatasetFormState('news-task');
			const file = new File(['x'], 'inputs.zip');
			form.inputsFile = file;

			expect(form.uploads()).toEqual([{ part: 'inputs', file }]);
			form.origin = 'later';
			expect(form.uploads()).toEqual([]);
			expect(form.toSource()).toEqual({ kind: 'later' });
		});

		it('asks a trusted evaluator for measures and a Docker evaluator for an image', () => {
			const form = new DatasetFormState('news-task', undefined, { irTask: true });
			form.stepIndex = 2;

			expect(form.uploadName).toBe('run.txt');
			form.evaluatorKind = 'trusted';
			expect(form.blocker).toBe('Name at least one measure to continue.');
			form.measures = ['nDCG@10'];
			expect(form.blocker).toBeUndefined();
			form.evaluatorKind = 'docker';
			expect(form.blocker).toBe('Enter the Docker image of the evaluator.');
		});

		it('checks the arguments only for the classification evaluator, which uses them', () => {
			const form = new DatasetFormState('news-task');
			form.stepIndex = 2;
			form.evaluatorKind = 'trusted';
			form.measures = ['f1'];
			form.trustedEvaluator = 'classification';
			form.additionalArgs = '{oops';

			expect(form.blocker).toBe('Fix the JSON of the evaluator arguments.');
			form.trustedEvaluator = 'retrieval';
			expect(form.blocker).toBeUndefined();
		});
	});

	describe('editing a dataset', () => {
		it('is filled with the settings and keeps its ID', () => {
			const form = new DatasetFormState('news-task', existing);
			form.name = 'Renamed';

			expect(form.title).toBe('Edit dataset');
			expect(form.datasetId).toBe(existing.id);
			expect(form.confidential).toBe(false);
			expect(form.measures).toEqual(['nDCG@10', 'RR']);
			expect(form.hasData).toBe(true);
		});

		it('saves the settings unchanged if nothing was edited', () => {
			const form = new DatasetFormState('news-task', existing);
			form.stepIndex = 2;

			expect(form.nextLabel).toBe('Save changes');
			expect(form.toSettings()).toEqual(existing);
		});

		it('opens on the ir_datasets import if the dataset has one', () => {
			const form = new DatasetFormState('news-task', {
				...existing,
				irDatasetsImport: { image: 'irds/import', command: 'import', truthCommand: '' }
			});

			expect(form.origin).toBe('ir-datasets');
			expect(form.toSettings().irDatasetsImport.image).toBe('irds/import');
		});
	});
});
