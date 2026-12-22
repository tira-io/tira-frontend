import type { ScreenId } from './flow.ts';

/** The title and the one-line introduction above each screen of the wizard. */
export const HEADINGS: Record<ScreenId, { title: string; lead: string }> = {
	chooser: {
		title: 'What do you want to submit?',
		lead: 'Choose what fits your software. You can come back and change this at any time.'
	},
	'code-method': {
		title: 'How do you want to submit your code?',
		lead: 'Code submissions are compatible with CI/CD systems like GitHub Actions. The next steps depend on your choice.'
	},
	'code-git': {
		title: 'Set up your Git repository',
		lead: 'Your code lives in a Git repository. It can be private or public.'
	},
	'code-env': {
		title: 'Prepare your environment',
		lead: 'Make sure you have an up-to-date, authenticated TIRA client.'
	},
	'code-submit': {
		title: 'Submit your code',
		lead: 'Assumes your code is in a directory "my-submission" that is under version control.'
	},
	'code-ci-git': {
		title: 'Set up your Git repository',
		lead: 'The GitHub Action needs your token as a repository secret.'
	},
	'code-ci-action': {
		title: 'Add the GitHub action',
		lead: 'The action builds your code and uploads it to TIRA.'
	},
	'code-ci-run': {
		title: 'Run the workflow',
		lead: 'Start the action once your repository contains the workflow.'
	},
	'docker-client': {
		title: 'Prepare the TIRA client',
		lead: 'Needed once per machine. Skip this step if your client is already authenticated.'
	},
	'docker-test': {
		title: 'Test your Docker image locally',
		lead: 'Check that your software works on your machine before you upload it.'
	},
	'docker-push': {
		title: 'Upload your Docker image',
		lead: 'Assumes your client is authenticated and your local test was successful. If not, go back.'
	},
	'runs-method': {
		title: 'How do you want to upload runs?',
		lead: 'Runs are results you have already computed.'
	},
	'runs-client': {
		title: 'Prepare the TIRA client',
		lead: 'Needed once per machine. Skip this step if your client is already authenticated.'
	},
	'runs-cli': {
		title: 'Upload your run',
		lead: 'Choose the dataset your run belongs to. The command is then filled in for you.'
	},
	'runs-group': {
		title: 'Choose an upload group',
		lead: 'Approaches are often evaluated on several datasets. Group runs from the same approach so they stay documented together.'
	},
	'runs-describe': {
		title: 'Describe your run',
		lead: 'The organizers ask for this with every run of the task.'
	},
	'runs-files': {
		title: 'Upload your run',
		lead: 'Choose the dataset and the file of your run.'
	},
	model: {
		title: 'Add a model (optional)',
		lead: 'Does your submission need an AI model to run? If not, you can skip this step.'
	}
};
