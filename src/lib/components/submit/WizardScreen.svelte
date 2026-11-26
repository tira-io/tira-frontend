<!--
	@component
	The content of the current screen of the submit wizard: its instructions, choices and inputs.
	Titles and introductions are in `HEADINGS`; the wizard renders them above this content.
-->
<script lang="ts">
	import SelectField from '../form/SelectField.svelte';
	import Switch from '../form/Switch.svelte';
	import TextField from '../form/TextField.svelte';
	import {
		cloudDownload,
		docker,
		code,
		folderUpload,
		laptop,
		mail,
		sync,
		terminal,
		webAsset
	} from '../icons/icons.ts';
	import ChoiceCards from './ChoiceCards.svelte';
	import CommandStep from './CommandStep.svelte';
	import FileDrop from './FileDrop.svelte';
	import InfoNote from './InfoNote.svelte';
	import TokenField from './TokenField.svelte';
	import UploadGroupForm from './UploadGroupForm.svelte';
	import {
		isHuggingFaceModel,
		type ModelSource,
		type SubmissionMethod,
		type SubmissionType
	} from './flow.ts';
	import { LINKS, SAMPLE_DATASETS, SAMPLE_FILES, SAMPLE_MODELS } from './sample.ts';
	import type { Task } from '#lib/data/index.ts';
	import type { CliTokenState } from './cli-token.svelte.ts';
	import type { WizardState } from './wizard.svelte.ts';

	let {
		wizard,
		task,
		token,
		loginHref
	}: {
		wizard: WizardState;
		task: Pick<Task, 'id' | 'name'>;
		token: CliTokenState;
		/** Where guests sign in to get their token. */
		loginHref: string;
	} = $props();

	const EXAMPLE_DATASET = 'archive-query-log/validation-20230221-training';

	const TYPE_OPTIONS: {
		value: SubmissionType;
		title: string;
		description: string;
		icon: string;
		badge?: string;
	}[] = [
		{
			value: 'code',
			title: 'Code submission',
			description:
				'Hand in a Git repository. TIRA builds a Docker image and collects experiment metadata for transparency and reproducibility.',
			icon: code,
			badge: 'Recommended'
		},
		{
			value: 'docker',
			title: 'Docker image',
			description: 'Test a ready-made image on your machine and upload it with the TIRA client.',
			icon: docker
		},
		{
			value: 'runs',
			title: 'Run upload',
			description:
				'Upload results you have already computed, from the command line or in the browser.',
			icon: folderUpload
		}
	];

	const METHOD_OPTIONS: Partial<
		Record<
			'code-method' | 'runs-method',
			{
				label: string;
				options: { value: SubmissionMethod; title: string; description: string; icon: string }[];
			}
		>
	> = {
		'code-method': {
			label: 'Submission method',
			options: [
				{
					value: 'local',
					title: 'From my local machine',
					description: 'Use the TIRA client to submit a directory from your Git repository.',
					icon: laptop
				},
				{
					value: 'ci',
					title: 'Via CI/CD, such as GitHub Actions',
					description: 'A GitHub Action in your repository builds and uploads your software.',
					icon: sync
				}
			]
		},
		'runs-method': {
			label: 'Upload method',
			options: [
				{
					value: 'cli',
					title: 'Via the command line',
					description: 'Upload a directory with the TIRA client.',
					icon: terminal
				},
				{
					value: 'ui',
					title: 'Via the web UI',
					description: 'Select your files in the browser.',
					icon: webAsset
				}
			]
		}
	};

	const MODEL_OPTIONS: {
		value: ModelSource;
		title: string;
		description: string;
		icon: string;
	}[] = [
		{
			value: 'hf',
			title: 'From Hugging Face',
			description: 'TIRA downloads the model for you.',
			icon: cloudDownload
		},
		{
			value: 'manual',
			title: 'Upload it manually',
			description: 'The organizers add a model that is not on Hugging Face.',
			icon: mail
		}
	];

	const DATASET_OPTIONS = SAMPLE_DATASETS.map(({ id, label }) => ({ value: id, label }));
	const DATASET_HELP = 'Sample datasets for this design.';

	const methodChoice = $derived(
		wizard.screen === 'code-method' || wizard.screen === 'runs-method'
			? METHOD_OPTIONS[wizard.screen]
			: undefined
	);

	const dockerCommand = (push: boolean) => [
		'# Adjust --image and --command to your software.',
		'tira-run \\',
		`  --input-dataset ${EXAMPLE_DATASET} \\`,
		'  --image YOUR-IMAGE \\',
		push ? "  --command 'YOUR-COMMAND' \\" : "  --command 'YOUR-COMMAND'",
		...(push ? ['  --push true'] : [])
	];

	/** The token in the login command: masked like the field above, a placeholder until loaded. */
	const loginTokenText = $derived(
		token.token ? (wizard.revealToken ? token.token : '••••••••') : 'YOUR-TOKEN'
	);

	const huggingFaceError = $derived(
		wizard.huggingFaceModel.trim() && !isHuggingFaceModel(wizard.huggingFaceModel)
			? 'Use the format organization/model-name.'
			: undefined
	);
</script>

{#snippet clientSteps()}
	<TokenField {token} {loginHref} bind:revealed={wizard.revealToken} />
	<CommandStep
		number={1}
		title="Install or update the TIRA client"
		description="Copy this into your terminal to install the TIRA client."
		code={['pip3 install --upgrade tira']}
	/>
	<CommandStep
		number={2}
		title="Authenticate"
		description="Uses your token above. It stays on your machine."
		code={[`tira-cli login --token ${loginTokenText}`]}
		copyText={token.token && `tira-cli login --token ${token.token}`}
	/>
	<CommandStep
		number={3}
		title="Verify the installation"
		description="This should finish without errors. If it does not, the installation documentation explains warnings and errors."
		code={['tira-cli verify-installation']}
		link={{ label: 'Installation documentation', href: LINKS.documentation }}
	/>
{/snippet}

{#snippet datasetSelect()}
	<SelectField
		label="Dataset"
		options={DATASET_OPTIONS}
		bind:value={wizard.datasetId}
		placeholder="Select a dataset"
		help={DATASET_HELP}
	/>
{/snippet}

{#if wizard.screen === 'chooser'}
	<ChoiceCards
		label="Submission type"
		options={TYPE_OPTIONS}
		value={wizard.type}
		onselect={(type) => wizard.chooseType(type)}
	/>
{:else if methodChoice}
	<ChoiceCards
		label={methodChoice.label}
		options={methodChoice.options}
		value={wizard.method}
		onselect={(method) => (wizard.method = method)}
	/>
{:else if wizard.screen === 'code-git'}
	<CommandStep
		number={1}
		title="Create a Git repository with your code"
		description="We recommend GitHub, but any Git hosting works for local submissions."
		link={{ label: 'Open GitHub', href: LINKS.github }}
	/>
	<InfoNote text="Next you install and authenticate the TIRA client on your machine." />
{:else if wizard.screen === 'code-env' || wizard.screen === 'docker-client' || wizard.screen === 'runs-client'}
	{@render clientSteps()}
{:else if wizard.screen === 'code-submit'}
	<CommandStep
		number={1}
		title="Make sure your Git repository is clean"
		description="This should report &quot;nothing to commit, working tree clean&quot;."
		code={['git status']}
	/>
	<CommandStep
		number={2}
		title="Submit your code"
		description="Adjust the parameters if needed. Run the command with --help to see all options."
		code={[`tira-cli code-submission --path my-submission --task ${task.id}`]}
		link={{ label: 'Documentation', href: LINKS.documentation }}
	/>
	<InfoNote
		title="What happens next"
		text="TIRA builds a Docker image from your repository. When the build is done, your software appears under Docker Submissions, where you can select and run it."
	/>
{:else if wizard.screen === 'code-ci-git'}
	<CommandStep
		number={1}
		title="Create a Git repository with your code"
		description="The repository can be private or public. We recommend GitHub."
		link={{ label: 'Open GitHub', href: LINKS.github }}
	/>
	<CommandStep
		number={2}
		title="Add the secret TIRA_CLIENT_TOKEN to the repository"
		description="In your repository open Settings, then Secrets and variables, then Actions, and add a new repository secret with this name:"
		code={['TIRA_CLIENT_TOKEN']}
	/>
	<CommandStep
		number={3}
		title="Paste your token as its value"
		description="Copy the token and paste it into the value field of the secret."
	/>
	<TokenField {token} {loginHref} bind:revealed={wizard.revealToken} />
{:else if wizard.screen === 'code-ci-action'}
	<CommandStep
		number={1}
		title="Download the GitHub action"
		description="The ZIP contains the workflow file. Its README shows how to connect the code of your repository to the action."
		link={{ label: 'Download the ZIP', href: LINKS.documentation, download: true }}
	/>
	<CommandStep
		number={2}
		title="Add the workflow file to your repository"
		description="Commit it at this path and push it to GitHub:"
		code={['.github/workflows/upload-software-to-tira.yml']}
	/>
{:else if wizard.screen === 'code-ci-run'}
	<CommandStep number={1} title="Open the Actions tab of your repository" />
	<CommandStep number={2} title="Select &quot;Upload Software to TIRA&quot;" />
	<CommandStep number={3} title="Click &quot;Run workflow&quot;" />
	<InfoNote
		title="What happens next"
		text="When the workflow has finished, your new submission appears under Docker Submissions, where you can select and run it."
	/>
{:else if wizard.screen === 'docker-test'}
	<CommandStep
		number={1}
		title="Run your image on a small example dataset"
		description="In TIRA, the environment variables $inputDataset and $outputDir are available. Your software reads the dataset from $inputDataset and writes its results to $outputDir. Use both in your command."
		code={dockerCommand(false)}
		copyText="tira-run --input-dataset {EXAMPLE_DATASET} --image YOUR-IMAGE --command 'YOUR-COMMAND'"
	/>
	<CommandStep
		number={2}
		title="Check the output"
		description="The results are written to the directory &quot;tira-output&quot;, or to the one you set with --output-directory. Verify that they look reasonable."
	/>
	<InfoNote
		text="If you take part in several tasks, you can also import your upload group."
		links={[{ label: 'Import your upload group', href: LINKS.forum }]}
	/>
{:else if wizard.screen === 'docker-push'}
	<CommandStep
		number={1}
		title="Append --push true to your tira-run command"
		description="This runs your software on a small test dataset on your computer and uploads it to TIRA after a successful run."
		code={dockerCommand(true)}
		copyText="tira-run --input-dataset {EXAMPLE_DATASET} --image YOUR-IMAGE --command 'YOUR-COMMAND' --push true"
	/>
	<InfoNote
		title="What happens next"
		text="tira-run prints the name of the new software. You can change its name and metadata later. Reload this page to start your newly added software."
		links={[
			{ label: 'Ask in the forum', href: LINKS.forum },
			{ label: 'Contact the organizers', href: LINKS.organizers }
		]}
	/>
{:else if wizard.screen === 'runs-cli'}
	{@render datasetSelect()}
	{#if wizard.dataset}
		<CommandStep
			number={1}
			title="Upload your run directory"
			description="Replace YOUR-UPLOAD with the directory that contains your run."
			code={[`tira-cli upload --dataset ${wizard.dataset.slug} --directory YOUR-UPLOAD`]}
		/>
	{/if}
{:else if wizard.screen === 'runs-group'}
	<UploadGroupForm
		bind:enabled={wizard.newGroup}
		bind:name={wizard.groupName}
		bind:naming={wizard.naming}
		bind:fileName={wizard.fileName}
	/>
{:else if wizard.screen === 'runs-files'}
	{@render datasetSelect()}
	<FileDrop
		files={wizard.hasFiles ? SAMPLE_FILES : []}
		onadd={() => (wizard.hasFiles = true)}
		onremove={() => (wizard.hasFiles = false)}
	/>
{:else if wizard.screen === 'model'}
	<div class="box">
		<Switch
			bind:checked={wizard.addModel}
			label="My software uses a model"
			description="TIRA makes the model available to your software. Skip this step if it uses none."
		/>
		{#if wizard.addModel}
			<ChoiceCards
				label="Model source"
				options={MODEL_OPTIONS}
				value={wizard.modelSource}
				onselect={(source) => (wizard.modelSource = source)}
			/>
			{#if wizard.modelSource === 'hf'}
				<div>
					<TextField
						label="Hugging Face model"
						bind:value={wizard.huggingFaceModel}
						help="Format: organization/model-name. TIRA downloads it with huggingface-cli."
						error={huggingFaceError}
					/>
					<ul class="suggestions" aria-label="Examples">
						{#each SAMPLE_MODELS as model (model)}
							<li>
								<button
									type="button"
									class="chip"
									onclick={() => (wizard.huggingFaceModel = model)}
								>
									{model}
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{:else if wizard.modelSource === 'manual'}
				<InfoNote
					title="Write to the organizers"
					text="Mention the task ({task.name}) and where your model is stored. The organizers, Webis, upload it for you."
					links={[
						{ label: 'Contact Webis', href: LINKS.organizers },
						{ label: 'Ask in the forum', href: LINKS.forum }
					]}
				/>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	.chip {
		height: 1.75rem;
		padding: 0 0.75rem;
		border: 1px solid var(--color-outline);
		border-radius: 0.625rem;
		background: var(--color-surface-raised);
		color: var(--color-text-muted);
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 0.844rem;
		font-weight: 600;
		cursor: pointer;
	}

	.chip:hover {
		background: var(--color-surface-mid);
	}

	.box {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
		border: 1px solid var(--color-outline-variant);
		border-radius: 1rem;
		background: var(--color-surface-raised);
	}
</style>
