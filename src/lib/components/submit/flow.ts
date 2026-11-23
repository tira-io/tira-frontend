/**
 * The screens of the submit wizard. What the user chooses first (type, then method) decides which
 * screens follow, so the sequence is data here and the components only render the current screen.
 */
import type { NotificationContent } from '#lib/components/notification/notifications.svelte.ts';
import { isHuggingFaceModel } from '#lib/data/huggingface.ts';

export { isHuggingFaceModel };

export type SubmissionType = 'code' | 'docker' | 'runs';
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
	| 'runs-files'
	| 'runs-client'
	| 'runs-cli'
	| 'model';

export interface Step {
	label: string;
	screen: ScreenId;
}

/** The steps of a route, without the optional model step that ends every route. */
function routeSteps(type: SubmissionType, method?: SubmissionMethod): Step[] {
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
		case 'runs':
			return method === 'ui'
				? [
						{ label: 'How?', screen: 'runs-method' },
						{ label: 'Upload group', screen: 'runs-group' },
						{ label: 'Upload files', screen: 'runs-files' }
					]
				: [
						{ label: 'How?', screen: 'runs-method' },
						{ label: 'Prepare client', screen: 'runs-client' },
						{ label: 'Upload', screen: 'runs-cli' }
					];
	}
}

/** The steps for a choice. Every route ends with the optional model step. */
export function stepsFor(type?: SubmissionType, method?: SubmissionMethod): Step[] {
	if (!type) return [];
	return [...routeSteps(type, method), { label: 'Model (optional)', screen: 'model' }];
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

/** What the last step's button says, if not "Done". */
export function finalLabel(type: SubmissionType, method?: SubmissionMethod): string {
	return type === 'runs' && method === 'ui' ? 'Upload files' : 'Done';
}

/** What the page tells the user after the last step. */
export function completionNotice(
	type: SubmissionType,
	method?: SubmissionMethod
): NotificationContent {
	switch (type) {
		case 'code':
			return method === 'ci'
				? {
						title: 'Workflow started',
						description: 'Your submission appears under Docker Submissions when it finishes.'
					}
				: {
						title: 'Code submitted',
						description: 'It appears under Docker Submissions once the build is done.'
					};
		case 'docker':
			return {
				title: 'Image pushed',
				description: 'Reload the page to start your new software.'
			};
		case 'runs':
			return method === 'ui'
				? { title: 'Run uploaded' }
				: {
						title: 'Upload command ready',
						description: 'Run it in your terminal.'
					};
	}
}
