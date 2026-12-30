import type {
	DatasetEvaluator,
	DatasetSettings,
	DatasetSplit,
	TaskId,
	TrustedEvaluator
} from '#lib/data/model.ts';
import { parseJsonText } from './json-field.ts';

export const DATASET_FORM_STEPS = [
	{ id: 'basics', label: 'Basics' },
	{ id: 'data', label: 'Data' },
	{ id: 'evaluation', label: 'Evaluation' }
] as const;
export type DatasetFormStep = (typeof DATASET_FORM_STEPS)[number]['id'];

/**
 * What the organizer has entered in the dataset form, and where in it they are. It starts from the
 * settings of an existing dataset. The form edits the settings only; the data of a dataset is
 * provided with the command line client.
 */
export class DatasetFormState {
	readonly taskId: TaskId;
	readonly #initial: DatasetSettings;

	stepIndex = $state(0);

	name = $state('');
	split: DatasetSplit = $state('test');
	description = $state('');
	/** Until the organizer sets it, confidentiality follows the split. */
	confidentialChoice: boolean | undefined = $state();
	visibleToParticipants = $state(true);
	leaderboardPublic = $state(false);
	autoUnblindRuns = $state(false);
	autoUnblindEvaluations = $state(false);

	uploadName = $state('predictions.jsonl');
	format: string[] = $state([]);
	formatConfiguration = $state('');
	truthFormat: string[] = $state([]);
	truthFormatConfiguration = $state('');
	irDatasetsId = $state('');
	chatnoirId = $state('');

	evaluatorKind: DatasetEvaluator['kind'] = $state('none');
	trustedEvaluator: TrustedEvaluator = $state('retrieval');
	measures: string[] = $state([]);
	additionalArgs = $state('');
	evaluatorImage = $state('');
	evaluatorCommand = $state('');

	constructor(taskId: TaskId, initial: DatasetSettings) {
		this.taskId = taskId;
		this.#initial = initial;
		this.name = initial.name;
		this.split = initial.split;
		this.description = initial.description;
		this.confidentialChoice = initial.confidential;
		this.visibleToParticipants = initial.visibleToParticipants;
		this.leaderboardPublic = initial.leaderboardPublic;
		this.autoUnblindRuns = initial.autoUnblindRuns;
		this.autoUnblindEvaluations = initial.autoUnblindEvaluations;
		this.uploadName = initial.uploadName;
		this.format = [...initial.format];
		this.formatConfiguration = initial.formatConfiguration;
		this.truthFormat = [...initial.truthFormat];
		this.truthFormatConfiguration = initial.truthFormatConfiguration;
		this.irDatasetsId = initial.irDatasetsId;
		this.chatnoirId = initial.chatnoirId;
		const { evaluator } = initial;
		this.evaluatorKind = evaluator.kind;
		if (evaluator.kind === 'trusted') {
			this.trustedEvaluator = evaluator.evaluator;
			this.measures = [...evaluator.measures];
			this.additionalArgs = evaluator.additionalArgs;
		} else if (evaluator.kind === 'docker') {
			this.evaluatorImage = evaluator.image;
			this.evaluatorCommand = evaluator.command;
		}
	}

	step: DatasetFormStep = $derived(DATASET_FORM_STEPS[this.stepIndex]?.id ?? 'basics');
	isLastStep = $derived(this.stepIndex === DATASET_FORM_STEPS.length - 1);
	/** Test data is confidential and training data public, unless the organizer decides otherwise. */
	confidential = $derived(this.confidentialChoice ?? this.split === 'test');

	get nextLabel(): string {
		return this.isLastStep ? 'Save changes' : 'Next';
	}

	/** The ID of the dataset, which cannot change. */
	get datasetId(): string {
		return this.#initial.id;
	}

	/** Whether the dataset holds data; `undefined` if the source cannot tell. */
	get hasData(): boolean | undefined {
		return this.#initial.hasData;
	}

	errors = $derived.by(() => {
		const jsonError = (text: string) => {
			const parsed = parseJsonText(text);
			return parsed.ok ? undefined : parsed.error;
		};
		return {
			formatConfiguration: jsonError(this.formatConfiguration),
			truthFormatConfiguration: jsonError(this.truthFormatConfiguration),
			additionalArgs: jsonError(this.additionalArgs)
		};
	});

	/** Why the organizer cannot continue yet, or nothing if they can. */
	blocker = $derived.by((): string | undefined => {
		switch (this.step) {
			case 'basics':
				if (!this.name.trim()) return 'Give the dataset a name to continue.';
				return undefined;
			case 'data':
				if (this.errors.formatConfiguration || this.errors.truthFormatConfiguration) {
					return 'Fix the JSON of the format settings.';
				}
				return undefined;
			case 'evaluation':
				if (this.evaluatorKind === 'trusted' && this.measures.length === 0) {
					return 'Name at least one measure to continue.';
				}
				if (
					this.evaluatorKind === 'trusted' &&
					this.trustedEvaluator === 'classification' &&
					this.errors.additionalArgs
				) {
					return 'Fix the JSON of the evaluator arguments.';
				}
				if (this.evaluatorKind === 'docker' && !this.evaluatorImage.trim()) {
					return 'Enter the Docker image of the evaluator.';
				}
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
	toSettings(): DatasetSettings {
		return {
			id: this.datasetId,
			name: this.name.trim(),
			taskId: this.#initial.taskId || this.taskId,
			split: this.split,
			description: this.description.trim(),
			confidential: this.confidential,
			visibleToParticipants: this.visibleToParticipants,
			leaderboardPublic: this.leaderboardPublic,
			autoUnblindRuns: this.autoUnblindRuns,
			autoUnblindEvaluations: this.autoUnblindEvaluations,
			uploadName: this.uploadName.trim(),
			format: [...this.format],
			formatConfiguration: this.formatConfiguration.trim(),
			truthFormat: [...this.truthFormat],
			truthFormatConfiguration: this.truthFormatConfiguration.trim(),
			irDatasetsId: this.irDatasetsId.trim(),
			chatnoirId: this.chatnoirId.trim(),
			irDatasetsImport: this.#initial.irDatasetsImport,
			evaluator: this.#evaluator(),
			evaluatorRepositoryId: this.#initial.evaluatorRepositoryId,
			hasData: this.#initial.hasData
		};
	}

	#evaluator(): DatasetEvaluator {
		switch (this.evaluatorKind) {
			case 'trusted':
				return {
					kind: 'trusted',
					evaluator: this.trustedEvaluator,
					measures: [...this.measures],
					additionalArgs:
						this.trustedEvaluator === 'classification' ? this.additionalArgs.trim() : ''
				};
			case 'docker':
				return {
					kind: 'docker',
					image: this.evaluatorImage.trim(),
					command: this.evaluatorCommand.trim()
				};
			case 'none':
				return { kind: 'none' };
		}
	}
}
