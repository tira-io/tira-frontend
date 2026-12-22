import {
	ADVANCED_TASK_SETTINGS,
	type AdvancedTaskSetting,
	type TaskSettings,
	type TaskType
} from '#lib/data/model.ts';
import { slugify } from '#lib/slug.ts';
import { isHttpUrl, parseJsonText, toJsonText } from './json-field.ts';

export const TASK_FORM_STEPS = [
	{ id: 'intro', label: 'Before you start' },
	{ id: 'details', label: 'Details' },
	{ id: 'participation', label: 'Participation' }
] as const;
export type TaskFormStep = (typeof TASK_FORM_STEPS)[number]['id'];

/** Labels of the expert settings, in the order the form shows them. */
export const ADVANCED_LABELS: Record<AdvancedTaskSetting, string> = {
	uploadFormFields: 'Upload form fields',
	submissionTabs: 'Submission tabs',
	allowedHostnames: 'Allowed host names for network access',
	taskExportMetadata: 'Export metadata',
	exportButtons: 'Export buttons'
};

/**
 * What the organizer has entered in the task form, and where in it they are. One form creates
 * and edits a task: created from existing settings, it edits them and opens on the details,
 * because whoever edits a task knows what it needs.
 */
export class TaskFormState {
	readonly mode: 'create' | 'edit';
	readonly #initial: TaskSettings | undefined;

	stepIndex = $state(0);

	organizerId = $state('');
	name = $state('');
	description = $state('');
	website = $state('');
	type: TaskType = $state('standard');
	featured = $state(false);
	requireRegistration = $state(false);
	requireGroups = $state(false);
	restrictGroups = $state(false);
	allowedTeams: string[] = $state([]);
	helpCommand = $state('');
	helpText = $state('');
	hideCliUpload = $state(false);
	allowNetworkAccessOnRequest = $state(false);
	irImage = $state('');
	irCommand = $state('');
	irResource = $state('');
	advanced: Record<AdvancedTaskSetting, string> = $state({
		uploadFormFields: '',
		submissionTabs: '',
		allowedHostnames: '',
		taskExportMetadata: '',
		exportButtons: ''
	});

	constructor(initial: TaskSettings | undefined, organizers: readonly string[] = []) {
		this.#initial = initial;
		this.mode = initial ? 'edit' : 'create';
		if (!initial) {
			// With a single organizer there is nothing to choose.
			this.organizerId = organizers.length === 1 ? organizers[0]! : '';
			return;
		}
		this.stepIndex = 1;
		this.organizerId = initial.organizerId ?? '';
		this.name = initial.name;
		this.description = initial.description;
		this.website = initial.website;
		this.type = initial.type;
		this.featured = initial.featured;
		this.requireRegistration = initial.requireRegistration;
		this.requireGroups = initial.requireGroups;
		this.restrictGroups = initial.restrictGroups;
		this.allowedTeams = [...initial.allowedTeams];
		this.helpCommand = initial.helpCommand;
		this.helpText = initial.helpText;
		this.hideCliUpload = initial.hideCliUpload;
		this.allowNetworkAccessOnRequest = initial.allowNetworkAccessOnRequest;
		this.irImage = initial.irReranking.image;
		this.irCommand = initial.irReranking.command;
		this.irResource = initial.irReranking.resource;
		for (const key of ADVANCED_TASK_SETTINGS) {
			this.advanced[key] = toJsonText(initial.advanced[key]);
		}
	}

	step: TaskFormStep = $derived(TASK_FORM_STEPS[this.stepIndex]?.id ?? 'intro');
	isLastStep = $derived(this.stepIndex === TASK_FORM_STEPS.length - 1);

	get title(): string {
		return this.mode === 'edit' ? 'Edit task' : 'New task';
	}

	get nextLabel(): string {
		if (!this.isLastStep) return 'Next';
		return this.mode === 'edit' ? 'Save changes' : 'Create task';
	}

	/** A new task's ID follows its name; an existing task keeps its ID. */
	get taskId(): string {
		return this.#initial?.id ?? slugify(this.name);
	}

	websiteError = $derived(
		this.website.trim() && !isHttpUrl(this.website)
			? 'Enter the full address, starting with https://'
			: undefined
	);

	advancedErrors: Partial<Record<AdvancedTaskSetting, string>> = $derived.by(() => {
		const errors: Partial<Record<AdvancedTaskSetting, string>> = {};
		for (const key of ADVANCED_TASK_SETTINGS) {
			const parsed = parseJsonText(this.advanced[key]);
			if (!parsed.ok) errors[key] = parsed.error;
		}
		return errors;
	});

	/** Why the organizer cannot continue yet, or nothing if they can. */
	blocker = $derived.by((): string | undefined => {
		switch (this.step) {
			case 'details':
				// An existing task keeps its organizer; the form only asks for one when creating.
				if (this.mode === 'create' && !this.organizerId) return 'Choose the organizer to continue.';
				if (!this.name.trim()) return 'Give the task a name to continue.';
				if (!this.taskId) return 'Use letters or digits in the name, so it can have an ID.';
				if (!this.description.trim()) return 'Describe the task to continue.';
				if (this.websiteError) return 'Fix the website to continue.';
				return undefined;
			case 'participation':
				if (this.restrictGroups && this.allowedTeams.length === 0) {
					return 'List the teams that may register, or allow all teams.';
				}
				if (Object.keys(this.advancedErrors).length > 0) {
					return 'Fix the JSON in the advanced settings.';
				}
				return undefined;
			case 'intro':
				return undefined;
		}
	});

	/** Only steps already reached can be revisited. */
	goToStep(index: number) {
		if (index <= this.stepIndex) this.stepIndex = index;
	}

	/** Goes one step back. Returns false on the first step, where there is nothing to go back to. */
	back(): boolean {
		if (this.stepIndex === 0) return false;
		this.stepIndex -= 1;
		return true;
	}

	/** Goes on. Returns true when this was the last step and the form is complete. */
	next(): boolean {
		if (this.blocker) return false;
		if (this.isLastStep) return true;
		this.stepIndex += 1;
		return false;
	}

	/** The settings to save. Only call it once `blocker` is clear on the last step. */
	toSettings(): TaskSettings {
		const advanced: Partial<Record<AdvancedTaskSetting, unknown>> = {};
		for (const key of ADVANCED_TASK_SETTINGS) {
			const parsed = parseJsonText(this.advanced[key]);
			advanced[key] = parsed.ok ? parsed.value : this.#initial?.advanced[key];
		}
		const isIrTask = this.type === 'ir';
		return {
			id: this.taskId,
			name: this.name.trim(),
			description: this.description.trim(),
			website: this.website.trim(),
			organizerId: this.organizerId || undefined,
			type: this.type,
			featured: this.featured,
			requireRegistration: this.requireRegistration,
			requireGroups: this.requireGroups,
			restrictGroups: this.restrictGroups,
			// An existing open task stores the teams that registered in the same list, so they are kept
			// even though the form only shows the list of closed tasks.
			allowedTeams: this.restrictGroups || this.mode === 'edit' ? [...this.allowedTeams] : [],
			helpCommand: this.helpCommand.trim(),
			helpText: this.helpText.trim(),
			hideCliUpload: this.hideCliUpload,
			allowNetworkAccessOnRequest: this.allowNetworkAccessOnRequest,
			irReranking: {
				image: isIrTask ? this.irImage.trim() : '',
				command: isIrTask ? this.irCommand.trim() : '',
				resource: isIrTask ? this.irResource.trim() : ''
			},
			advanced
		};
	}
}
