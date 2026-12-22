import { describe, expect, it } from 'vitest';
import type { TaskSettings } from '#lib/data/model.ts';
import { TaskFormState } from './task-form.svelte.ts';

const existing: TaskSettings = {
	id: 'touche-image-retrieval',
	name: 'Touché Image Retrieval',
	description: 'Find images for arguments.',
	website: 'https://touche.webis.de',
	organizerId: 'webis',
	type: 'ir',
	featured: true,
	requireRegistration: true,
	requireGroups: false,
	restrictGroups: true,
	allowedTeams: ['team-a', 'team-b'],
	helpCommand: 'tira-run --help',
	helpText: 'Ask in the forum.',
	hideCliUpload: false,
	allowNetworkAccessOnRequest: true,
	irReranking: { image: 'webis/bm25', command: 'bm25 $input', resource: 'small' },
	advanced: { submissionTabs: ['docker'] }
};

describe('TaskFormState', () => {
	describe('creating a task', () => {
		it('starts before the details, with the only organizer chosen', () => {
			const form = new TaskFormState(undefined, ['webis']);

			expect(form.step).toBe('intro');
			expect(form.title).toBe('New task');
			expect(form.organizerId).toBe('webis');
		});

		it('lets the organizer choose when there are several', () => {
			const form = new TaskFormState(undefined, ['webis', 'pan']);
			form.next();
			form.name = 'News';
			form.description = 'About news.';

			expect(form.blocker).toBe('Choose the organizer to continue.');
			form.organizerId = 'pan';
			expect(form.blocker).toBeUndefined();
		});

		it('derives the ID from the name', () => {
			const form = new TaskFormState(undefined, ['webis']);
			form.name = 'Touché: Image Retrieval 2025';

			expect(form.taskId).toBe('touche-image-retrieval-2025');
		});

		it('blocks the details until name and description are given and the website is valid', () => {
			const form = new TaskFormState(undefined, ['webis']);
			expect(form.next()).toBe(false);
			expect(form.step).toBe('details');

			expect(form.blocker).toBe('Give the task a name to continue.');
			form.name = '!!!';
			expect(form.blocker).toBe('Use letters or digits in the name, so it can have an ID.');
			form.name = 'News';
			expect(form.blocker).toBe('Describe the task to continue.');
			form.description = 'About news.';
			form.website = 'news.example';
			expect(form.blocker).toBe('Fix the website to continue.');
			expect(form.websiteError).toBeDefined();
			form.website = 'https://news.example';
			expect(form.blocker).toBeUndefined();

			expect(form.next()).toBe(false);
			expect(form.step).toBe('participation');
			expect(form.nextLabel).toBe('Create task');
		});

		it('asks for the allowed teams when registration is restricted, and for valid JSON', () => {
			const form = new TaskFormState(undefined, ['webis']);
			form.stepIndex = 2;

			form.restrictGroups = true;
			expect(form.blocker).toBe('List the teams that may register, or allow all teams.');
			form.allowedTeams = ['team-a'];
			form.advanced.exportButtons = '{oops';
			expect(form.blocker).toBe('Fix the JSON in the advanced settings.');
			form.advanced.exportButtons = '[]';
			expect(form.blocker).toBeUndefined();
			expect(form.next()).toBe(true);
		});

		it('only revisits steps already reached', () => {
			const form = new TaskFormState(undefined, ['webis']);
			form.goToStep(2);

			expect(form.step).toBe('intro');
			expect(form.back()).toBe(false);
		});
	});

	describe('editing a task', () => {
		it('opens on the details, filled with the settings', () => {
			const form = new TaskFormState(existing);

			expect(form.step).toBe('details');
			expect(form.title).toBe('Edit task');
			expect(form.name).toBe(existing.name);
			expect(form.allowedTeams).toEqual(['team-a', 'team-b']);
			expect(form.irImage).toBe('webis/bm25');
			expect(form.advanced.submissionTabs).toBe('[\n  "docker"\n]');
			expect(form.blocker).toBeUndefined();
		});

		it('keeps the ID when the name changes', () => {
			const form = new TaskFormState(existing);
			form.name = 'Renamed';

			expect(form.taskId).toBe(existing.id);
		});

		it('does not ask for an organizer the task does not name', () => {
			const form = new TaskFormState({ ...existing, organizerId: undefined });

			expect(form.blocker).toBeUndefined();
		});

		it('saves the settings unchanged if nothing was edited', () => {
			const form = new TaskFormState(existing);
			form.stepIndex = 2;

			expect(form.nextLabel).toBe('Save changes');
			expect(form.toSettings()).toEqual(existing);
		});

		it('drops what only applies to settings that were turned off', () => {
			const form = new TaskFormState(existing);
			form.type = 'standard';
			form.advanced.submissionTabs = '';

			const settings = form.toSettings();
			expect(settings.irReranking).toEqual({ image: '', command: '', resource: '' });
			expect(settings.advanced.submissionTabs).toBeUndefined();
		});

		it('keeps the teams that registered for an open task', () => {
			const form = new TaskFormState({ ...existing, restrictGroups: false });
			form.description = 'A better description';

			expect(form.toSettings().allowedTeams).toEqual(['team-a', 'team-b']);
		});

		it('keeps the listed teams when a closed task is opened', () => {
			const form = new TaskFormState(existing);
			form.restrictGroups = false;

			expect(form.toSettings()).toMatchObject({
				restrictGroups: false,
				allowedTeams: ['team-a', 'team-b']
			});
		});
	});
});
