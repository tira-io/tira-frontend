/**
 * The screens of the submit wizard. What the user chooses first (type, then method) and what the
 * organizers of the task accept decide which screens follow, so the sequence is data here and the
 * components only render the current screen.
 */
import type {
	NotificationContent,
	NotificationKind
} from '#lib/components/notification/notifications.svelte.ts';
import { isHuggingFaceModel } from '#lib/data/huggingface.ts';
import type { SubmissionOptions } from '#lib/data/model.ts';
import { DEFAULT_SUBMISSION_OPTIONS } from '#lib/data/submission-options.ts';

export { isHuggingFaceModel };

/** What can be submitted, in the order it is offered. */
export const SUBMISSION_TYPES = ['code', 'docker', 'runs'] as const;
export type SubmissionType = (typeof SUBMISSION_TYPES)[number];
export type SubmissionMethod = 'local' | 'ci' | 'cli' | 'ui';
/** Where an optional model comes from. */
export type ModelSource = 'hf' | 'manual';

export type ScreenId =
	| 'chooser'
	| 'code-method'
	| 'code-git'
	| 'code-env'
	| 'code-submit'
	| 'code-ci-git'
	| 'code-ci-action'
	| 'code-ci-run'
	| 'docker-client'
	| 'docker-test'
	| 'docker-push'
	| 'runs-method'
	| 'runs-group'
	| 'runs-describe'
	| 'runs-files'
	| 'runs-client'
	| 'runs-cli'
	| 'model';

export interface Step {
	label: string;
	screen: ScreenId;
}

/** The steps of a route, without the optional model step. */
function routeSteps(
	type: SubmissionType,
	method: SubmissionMethod | undefined,
	options: SubmissionOptions
): Step[] {
	switch (type) {
		case 'code':
			return method === 'ci'
				? [
						{ label: 'How?', screen: 'code-method' },
						{ label: 'Set up Git repository', screen: 'code-ci-git' },
						{ label: 'Add the GitHub action', screen: 'code-ci-action' },
						{ label: 'Submit', screen: 'code-ci-run' }
					]
				: [
						{ label: 'How?', screen: 'code-method' },
						{ label: 'Set up Git repository', screen: 'code-git' },
						{ label: 'Prepare environment', screen: 'code-env' },
						{ label: 'Submit', screen: 'code-submit' }
					];
		case 'docker':
			return [
				{ label: 'Prepare client', screen: 'docker-client' },
				{ label: 'Test locally', screen: 'docker-test' },
				{ label: 'Upload', screen: 'docker-push' }
			];
		case 'runs': {
			const upload: Step[] = [
				options.runUpload === 'described'
					? { label: 'Describe run', screen: 'runs-describe' }
					: { label: 'Upload group', screen: 'runs-group' },
				{ label: 'Upload run', screen: 'runs-files' }
			];
			if (options.uploadOnWebsiteOnly) return upload;
			return [
				{ label: 'How?', screen: 'runs-method' },
				...(method === 'ui'
					? upload
					: ([
							{ label: 'Prepare client', screen: 'runs-client' },
							{ label: 'Upload', screen: 'runs-cli' }
						] satisfies Step[]))
			];
		}
	}
}

/**
 * The steps for a choice. Software ends with the optional model step, if the task accepts models;
 * uploaded runs do not, because nothing of them runs on TIRA.
 */
export function stepsFor(
	type?: SubmissionType,
	method?: SubmissionMethod,
	options: SubmissionOptions = DEFAULT_SUBMISSION_OPTIONS
): Step[] {
	if (!type) return [];
	const steps = routeSteps(type, method, options);
	return type !== 'runs' && options.channels.includes('models')
		? [...steps, { label: 'Model (optional)', screen: 'model' }]
		: steps;
}

export const TYPE_NAMES: Record<SubmissionType, string> = {
	code: 'Code submission',
	docker: 'Docker image',
	runs: 'Run upload'
};

export const DIALOG_TITLES: Record<SubmissionType, string> = {
	code: 'New code submission',
	docker: 'New Docker submission',
	runs: 'New run upload'
};

export const METHOD_NAMES: Record<SubmissionMethod, string> = {
	local: 'Local machine',
	ci: 'CI/CD',
	cli: 'Command line',
	ui: 'Web UI'
};

export const MODEL_SOURCE_NAMES: Record<ModelSource, string> = {
	hf: 'Hugging Face',
	manual: 'Added by the organizers'
};

/** What the page tells the user once the wizard is done. */
export interface WizardCompletion extends NotificationContent {
	readonly kind: NotificationKind;
}

/**
 * The completion of a route. Only an upload on the website has happened by then. Commands and
 * workflows run on the user's side, where the wizard cannot see them, so it only says what follows.
 */
export function completionOf(type: SubmissionType, method?: SubmissionMethod): WizardCompletion {
	if (type === 'runs') {
		return method === 'ui'
			? {
					kind: 'success',
					title: 'Run uploaded',
					description:
						'It is listed under Submissions. It might take a few minutes until the evaluation is finished.'
				}
			: {
					kind: 'info',
					title: 'Upload command ready',
					description: 'Run it in your terminal. Your run is then listed under Submissions.'
				};
	}
	return {
		kind: 'info',
		title: 'Your software is not on TIRA yet',
		description: `Once the ${method === 'ci' ? 'workflow' : 'command'} has finished, it is listed under Submissions, where you can run it.`
	};
}
