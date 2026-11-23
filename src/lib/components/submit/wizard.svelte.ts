import {
	DIALOG_TITLES,
	METHOD_NAMES,
	MODEL_SOURCE_NAMES,
	TYPE_NAMES,
	completionNotice,
	finalLabel,
	isHuggingFaceModel,
	stepsFor,
	type ModelSource,
	type ScreenId,
	type SubmissionMethod,
	type SubmissionType
} from './flow.ts';
import type { NotificationContent } from '#lib/components/notification/notifications.svelte.ts';
import { SAMPLE_DATASETS } from './sample.ts';

export type FileNaming = 'auto' | 'manual';

/** What the user has chosen and entered in the submit wizard, and where in the flow they are. */
export class WizardState {
	/** The chosen type. It only starts the route once the user continues from the chooser. */
	type: SubmissionType | undefined = $state();
	method: SubmissionMethod | undefined = $state();
	started = $state(false);
	stepIndex = $state(0);

	revealToken = $state(false);
	datasetId = $state('');
	hasFiles = $state(false);
	newGroup = $state(false);
	groupName = $state('');
	naming: FileNaming = $state('auto');
	fileName = $state('');

	addModel = $state(false);
	modelSource: ModelSource | undefined = $state();
	huggingFaceModel = $state('');

	/** The steps of the route, once started. */
	steps = $derived(this.started ? stepsFor(this.type, this.method) : []);
	screen: ScreenId = $derived(this.steps[this.stepIndex]?.screen ?? 'chooser');
	isLastStep = $derived(this.started && this.stepIndex === this.steps.length - 1);
	dataset = $derived(SAMPLE_DATASETS.find((dataset) => dataset.id === this.datasetId));

	title = $derived(this.started && this.type ? DIALOG_TITLES[this.type] : 'New submission');
	/** "Step 2 of 4", or "Start" while the type is still open. */
	progress = $derived(
		this.started ? `Step ${this.stepIndex + 1} of ${this.steps.length}` : 'Start'
	);
	nextLabel = $derived(this.isLastStep && this.type ? finalLabel(this.type, this.method) : 'Next');

	/** Why the user cannot continue yet, or nothing if they can. */
	blocker = $derived.by((): string | undefined => {
		switch (this.screen) {
			case 'chooser':
				return this.type ? undefined : 'Choose an option to continue.';
			case 'code-method':
			case 'runs-method':
				return this.method ? undefined : 'Choose an option to continue.';
			case 'runs-cli':
				return this.datasetId ? undefined : 'Select a dataset to continue.';
			case 'runs-group':
				if (!this.newGroup) return 'Turn on "new approach" to create an upload group.';
				return this.groupName.trim() ? undefined : 'Give the approach a name to continue.';
			case 'runs-files':
				if (!this.datasetId) return 'Select a dataset to continue.';
				return this.hasFiles ? undefined : 'Add at least one file to continue.';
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
		if (this.method && this.stepIndex > 0) {
			choices.push({ name: 'Method', value: METHOD_NAMES[this.method] });
		}
		const showsDataset = this.screen === 'runs-cli' || this.screen === 'runs-files';
		if (this.dataset && showsDataset) choices.push({ name: 'Dataset', value: this.dataset.label });
		if (this.addModel && this.modelSource) {
			choices.push({ name: 'Model', value: MODEL_SOURCE_NAMES[this.modelSource] });
		}
		return choices;
	});

	chooseType(type: SubmissionType) {
		if (type !== this.type) this.method = undefined;
		this.type = type;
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
	get completion(): NotificationContent | undefined {
		return this.type ? completionNotice(this.type, this.method) : undefined;
	}
}
