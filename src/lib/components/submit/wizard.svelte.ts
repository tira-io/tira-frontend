import {
	DIALOG_TITLES,
	METHOD_NAMES,
	MODEL_SOURCE_NAMES,
	SUBMISSION_TYPES,
	TYPE_NAMES,
	completionOf,
	isHuggingFaceModel,
	stepsFor,
	type ModelSource,
	type ScreenId,
	type SubmissionMethod,
	type SubmissionType,
	type WizardCompletion
} from './flow.ts';
import type { SubmissionOptions, TaskDataset } from '#lib/data/model.ts';
import { emptyAnswers, firstAnswerError, type RunAnswers } from './run-fields.ts';

export type FileNaming = 'auto' | 'manual';

/** An upload group to choose. */
export interface GroupChoice {
	readonly id: string;
	readonly name: string;
}

/** What the wizard gets from the page. The datasets and groups may arrive while it is open. */
export interface WizardInput {
	readonly options: SubmissionOptions;
	readonly datasets: readonly TaskDataset[];
	/** The upload groups of the team; empty until they are loaded. */
	readonly groups: readonly GroupChoice[];
}

/** What the user has chosen and entered in the submit wizard, and where in the flow they are. */
export class WizardState {
	/** The chosen type. It only starts the route once the user continues from the chooser. */
	type: SubmissionType | undefined = $state();
	#method: SubmissionMethod | undefined = $state();
	started = $state(false);
	stepIndex = $state(0);

	revealToken = $state(false);
	datasetId = $state('');
	/** The run: one file, or a ZIP of several. */
	file: File | undefined = $state.raw();
	/** The chosen group, unless `newGroup`. */
	groupId = $state('');
	newGroup = $state(false);
	groupName = $state('');
	naming: FileNaming = $state('auto');
	fileName = $state('');
	/** The answers that describe the run, on tasks that ask for them. */
	answers: RunAnswers = $state({});

	addModel = $state(false);
	modelSource: ModelSource | undefined = $state();
	huggingFaceModel = $state('');

	readonly #input: () => WizardInput;
	/** Groups created here, which the loaded ones do not contain. */
	#createdGroups: readonly GroupChoice[] = $state.raw([]);

	/** @param input Read again whenever it changes. */
	constructor(input: () => WizardInput) {
		this.#input = input;
		this.answers = emptyAnswers(this.options.runFields);
		if (this.types.length === 1) this.type = this.types[0];
	}

	options = $derived.by(() => this.#input().options);
	datasets = $derived.by(() => this.#input().datasets);
	groups = $derived.by(() => {
		const { groups } = this.#input();
		// Loaded again after one was created, the groups contain it.
		const missing = this.#createdGroups.filter(
			(created) => !groups.some(({ id }) => id === created.id)
		);
		return [...groups, ...missing];
	});
	/** What the task accepts. */
	types = $derived(SUBMISSION_TYPES.filter((type) => this.options.channels.includes(type)));

	/** The steps of the route, once started. */
	steps = $derived(this.started ? stepsFor(this.type, this.method, this.options) : []);
	screen: ScreenId = $derived(this.steps[this.stepIndex]?.screen ?? 'chooser');
	isLastStep = $derived(this.started && this.stepIndex === this.steps.length - 1);
	dataset = $derived(this.datasets.find((dataset) => dataset.id === this.datasetId));
	group = $derived(this.groups.find((group) => group.id === this.groupId));

	title = $derived(this.started && this.type ? DIALOG_TITLES[this.type] : 'New submission');
	/** "Step 2 of 4", or "Start" while the type is still open. */
	progress = $derived(
		this.started ? `Step ${this.stepIndex + 1} of ${this.steps.length}` : 'Start'
	);

	/** What the last step sends to TIRA; nothing for routes that end with instructions. */
	sends: 'run' | 'model' | undefined = $derived.by(() => {
		if (!this.isLastStep) return undefined;
		if (this.screen === 'runs-files') return 'run';
		return this.screen === 'model' && this.addModel && this.modelSource === 'hf'
			? 'model'
			: undefined;
	});
	nextLabel = $derived.by(() => {
		if (!this.isLastStep) return 'Next';
		return this.sends === 'run' ? 'Upload run' : this.sends === 'model' ? 'Import model' : 'Done';
	});

	/** Why the user cannot continue yet, or nothing if they can. */
	blocker = $derived.by((): string | undefined => {
		switch (this.screen) {
			case 'chooser':
				if (this.types.length === 0) return 'This task accepts no submissions at the moment.';
				return this.type ? undefined : 'Choose an option to continue.';
			case 'code-method':
			case 'runs-method':
				return this.method ? undefined : 'Choose an option to continue.';
			case 'runs-cli':
				return this.dataset ? undefined : 'Select a dataset to continue.';
			case 'runs-group':
				if (!this.newGroup) {
					if (this.group) return undefined;
					return this.groups.length > 0
						? 'Choose an upload group or turn on "new approach".'
						: 'Turn on "new approach" to create an upload group.';
				}
				if (!this.groupName.trim()) return 'Give the approach a name to continue.';
				return this.naming === 'manual' && !this.fileName.trim()
					? 'Enter the file name to continue.'
					: undefined;
			case 'runs-describe':
				return firstAnswerError(this.options.runFields, this.answers);
			case 'runs-files':
				if (!this.dataset) return 'Select a dataset to continue.';
				return this.file ? undefined : 'Add the file of your run to continue.';
			case 'model':
				if (!this.addModel) return undefined;
				if (!this.modelSource) return 'Choose where the model comes from.';
				if (this.modelSource === 'hf' && !isHuggingFaceModel(this.huggingFaceModel)) {
					return 'Enter a valid model name to continue.';
				}
				return undefined;
			default:
				return undefined;
		}
	});

	/** The choices made so far, for the summary beside the steps. */
	choices = $derived.by(() => {
		const choices: { name: string; value: string }[] = [];
		if (!this.started || !this.type) return choices;
		choices.push({ name: 'Type', value: TYPE_NAMES[this.type] });
		if (this.method && (this.stepIndex > 0 || this.#methodIsFixed)) {
			choices.push({ name: 'Method', value: METHOD_NAMES[this.method] });
		}
		if (this.screen === 'runs-files' && this.options.runUpload === 'grouped') {
			const group = this.newGroup ? this.groupName.trim() : this.group?.name;
			if (group) choices.push({ name: 'Upload group', value: group });
		}
		const showsDataset = this.screen === 'runs-cli' || this.screen === 'runs-files';
		if (this.dataset && showsDataset) choices.push({ name: 'Dataset', value: this.dataset.name });
		if (this.addModel && this.modelSource) {
			choices.push({ name: 'Model', value: MODEL_SOURCE_NAMES[this.modelSource] });
		}
		return choices;
	});

	/** Runs are uploaded on the website only, so there is nothing to choose. */
	#methodIsFixed = $derived.by(() => this.type === 'runs' && this.options.uploadOnWebsiteOnly);

	get method(): SubmissionMethod | undefined {
		return this.#methodIsFixed ? 'ui' : this.#method;
	}

	set method(method: SubmissionMethod | undefined) {
		this.#method = method;
	}

	chooseType(type: SubmissionType) {
		if (type !== this.type) this.#method = undefined;
		this.type = type;
	}

	/** The new group exists now: it stays chosen, so another attempt does not create it again. */
	useCreatedGroup(group: GroupChoice) {
		this.#createdGroups = [...this.#createdGroups, group];
		this.groupId = group.id;
		this.newGroup = false;
	}

	/** Only steps already reached can be revisited; later ones depend on the current one. */
	goToStep(index: number) {
		if (index <= this.stepIndex) this.stepIndex = index;
	}

	/** Goes one step back. Returns false from the chooser, where there is nothing to go back to. */
	back(): boolean {
		if (!this.started) return false;
		if (this.stepIndex === 0) this.started = false;
		else this.stepIndex -= 1;
		return true;
	}

	/** Goes on. Returns true when this was the last step and the wizard is done. */
	next(): boolean {
		if (this.blocker) return false;
		if (!this.started) {
			this.started = true;
			this.stepIndex = 0;
		} else if (this.isLastStep) {
			return true;
		} else {
			this.stepIndex += 1;
		}
		return false;
	}

	/** What the page tells the user once the wizard is done. */
	get completion(): WizardCompletion | undefined {
		return this.type ? completionOf(this.type, this.method) : undefined;
	}
}
