import { describe, expect, it } from 'vitest';
import type { SubmissionOptions } from '#lib/data/model.ts';
import { DEFAULT_SUBMISSION_OPTIONS } from '#lib/data/submission-options.ts';
import { WizardState, type GroupChoice } from './wizard.svelte.ts';

function create(options: Partial<SubmissionOptions> = {}) {
	const input = $state({
		options: { ...DEFAULT_SUBMISSION_OPTIONS, ...options },
		datasets: [{ id: 'd', name: 'Dataset' }],
		groups: [] as GroupChoice[]
	});
	return { input, wizard: new WizardState(() => input) };
}

describe('WizardState', () => {
	it('chooses the type if the task accepts only one', () => {
		expect(create().wizard.type).toBeUndefined();
		expect(create({ channels: ['docker', 'models'] }).wizard.type).toBe('docker');
	});

	it('uploads on the website without asking if the organizers want that', () => {
		const { wizard } = create({ channels: ['runs'], uploadOnWebsiteOnly: true });
		wizard.next();

		expect(wizard.method).toBe('ui');
		expect(wizard.screen).toBe('runs-group');
		expect(wizard.choices).toContainEqual({ name: 'Method', value: 'Web UI' });
	});

	it('follows the groups that load while it is open', () => {
		const { input, wizard } = create({ channels: ['runs'], uploadOnWebsiteOnly: true });
		wizard.next();
		expect(wizard.blocker).toContain('Turn on "new approach"');

		input.groups = [{ id: '7', name: 'BM25' }];
		expect(wizard.blocker).toContain('Choose an upload group');
		wizard.groupId = '7';
		expect(wizard.blocker).toBeUndefined();
	});

	it('keeps a created group chosen, and lists it once if the groups load again', () => {
		const { input, wizard } = create({ channels: ['runs'], uploadOnWebsiteOnly: true });
		wizard.newGroup = true;
		wizard.useCreatedGroup({ id: '8', name: 'New' });
		expect(wizard.newGroup).toBe(false);
		expect(wizard.group).toEqual({ id: '8', name: 'New' });

		input.groups = [{ id: '8', name: 'New' }];
		expect(wizard.groups).toEqual([{ id: '8', name: 'New' }]);
	});

	it('sends a run or a model with the last step only', () => {
		const { wizard } = create({ channels: ['docker', 'models'] });
		for (let i = 0; i < 4; i += 1) wizard.next();
		expect(wizard.screen).toBe('model');
		expect([wizard.sends, wizard.nextLabel]).toEqual([undefined, 'Done']);

		wizard.addModel = true;
		wizard.modelSource = 'hf';
		expect([wizard.sends, wizard.nextLabel]).toEqual(['model', 'Import model']);
	});

	it('asks for the file name if the user names uploaded files', () => {
		const { wizard } = create({ channels: ['runs'], uploadOnWebsiteOnly: true });
		wizard.next();
		wizard.newGroup = true;
		wizard.groupName = 'x';
		wizard.naming = 'manual';
		expect(wizard.blocker).toBe('Enter the file name to continue.');
		wizard.fileName = 'run.txt';
		expect(wizard.blocker).toBeUndefined();
	});
});
