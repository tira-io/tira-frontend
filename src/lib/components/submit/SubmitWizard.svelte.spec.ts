import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import type { SubmissionOptions, Task, UploadGroupDetails } from '#lib/data/model.ts';
import { DEFAULT_RUN_FIELDS, DEFAULT_SUBMISSION_OPTIONS } from '#lib/data/submission-options.ts';
import type { SubmissionService } from '#lib/data/submission-service.ts';
import SubmitWizard from './SubmitWizard.svelte';

const task: Pick<Task, 'id' | 'name' | 'organizer' | 'submissionOptions'> = {
	id: 'archive-query-log',
	name: 'Archive Query Log',
	organizer: { id: 'webis', name: 'Webis' }
};
const datasets = [
	{ id: 'aql-20230221-training', name: 'Validation 2023' },
	{ id: 'aql-20230514-test', name: 'Test 2023' }
];
const submitter = { userId: 'jonas', teamId: 'team-a' };
const TOKEN = 'tira-4f9c2a71e8d3b605';
const GROUPS = [
	{ id: '1', name: 'default upload', imported: false },
	{ id: '7', name: 'BM25', imported: false }
];

interface Options {
	loadCliToken?: Mock<() => Promise<string>>;
	submissionOptions?: Partial<SubmissionOptions>;
	groups?: UploadGroupDetails[];
	service?: Partial<SubmissionService>;
}

function open({
	loadCliToken = vi.fn(async () => TOKEN),
	submissionOptions,
	groups = GROUPS,
	service = {}
}: Options = {}) {
	const spies = {
		onclose: vi.fn(),
		ondone: vi.fn(),
		onsubmitted: vi.fn(),
		onsignedout: vi.fn(),
		loadCliToken,
		loadUploadGroups: vi.fn(async () => groups),
		uploadRun: vi.fn<SubmissionService['uploadRun']>(async () => {}),
		createUploadGroup: vi.fn<SubmissionService['createUploadGroup']>(async () => ({ id: '8' })),
		mountHuggingFaceModel: vi.fn<SubmissionService['mountHuggingFaceModel']>(async () => {})
	};
	const { uploadRun, createUploadGroup, mountHuggingFaceModel, ...callbacks } = spies;
	const submissions = async () =>
		({
			uploadRun,
			createUploadGroup,
			mountHuggingFaceModel,
			getActionTemplateUrl: () => 'https://tira.example/template.zip',
			...service
		}) as SubmissionService;
	return {
		...spies,
		rendered: render(SubmitWizard, {
			task: {
				...task,
				submissionOptions: submissionOptions && {
					...DEFAULT_SUBMISSION_OPTIONS,
					...submissionOptions
				}
			},
			datasets,
			submitter,
			submissions,
			submissionsHref: {
				software: '/tasks/t/submissions',
				uploads: '/tasks/t/submissions/uploads'
			},
			loginHref: '/login?next=%2Ftasks%2Ft',
			...callbacks
		})
	};
}

const next = () => page.getByRole('button', { name: 'Next' });

async function chooseDocker() {
	await page.getByRole('radio', { name: /^Docker image/ }).click();
	await next().click();
}

/** Goes to the first step of an upload on the website. */
async function chooseWebUpload() {
	await page.getByRole('radio', { name: /^Run upload/ }).click();
	await next().click();
	await page.getByRole('radio', { name: /Via the web UI/ }).click();
	await next().click();
}

const RUN = new File(['q1 0 d1 1 0.9 bm25'], 'run.txt');

/** Fills in the last step of an upload and sends it. */
async function uploadRun(file = RUN) {
	await page.getByRole('combobox', { name: 'Dataset' }).selectOptions('Test 2023');
	const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
	await userEvent.upload(input, file);
	await page.getByRole('button', { name: 'Upload run', exact: true }).click();
}

describe('SubmitWizard.svelte', () => {
	it('opens as a modal dialog on the type chooser, without a model type', async () => {
		await open().rendered;

		await expect.element(page.getByRole('dialog', { name: 'New submission' })).toBeVisible();
		await expect.element(page.getByRole('radio', { name: /^Docker image/ })).toBeVisible();
		await expect
			.element(page.getByRole('radio', { name: /^Model upload/ }))
			.not.toBeInTheDocument();
	});

	it('closes from the cancel button without reporting a result', async () => {
		const { onclose, ondone, rendered } = open();
		await rendered;

		await page.getByRole('button', { name: 'Cancel' }).click();

		expect(onclose).toHaveBeenCalledOnce();
		expect(ondone).not.toHaveBeenCalled();
	});

	it('stays on the chooser until the user continues with a chosen type', async () => {
		await open().rendered;

		await expect.element(next()).toBeDisabled();
		await page.getByRole('radio', { name: /^Docker image/ }).click();
		await expect
			.element(page.getByRole('heading', { name: 'What do you want to submit?' }))
			.toBeVisible();

		await next().click();
		await expect
			.element(page.getByRole('heading', { name: 'Prepare the TIRA client' }))
			.toBeVisible();
	});

	it('only continues once an option is chosen', async () => {
		await open().rendered;
		await page.getByRole('radio', { name: /Code submission/ }).click();
		await next().click();

		await expect.element(next()).toBeDisabled();
		await expect.element(page.getByText('Choose an option to continue.')).toBeVisible();

		await page.getByRole('radio', { name: /Via CI\/CD/ }).click();
		await expect.element(next()).toBeEnabled();
	});

	it('returns from the first step to the chooser with the type still chosen', async () => {
		await open().rendered;
		await chooseDocker();

		await page.getByRole('button', { name: 'Change type' }).click();

		await expect
			.element(page.getByRole('radio', { name: /^Docker image/ }))
			.toHaveAttribute('aria-checked', 'true');
	});

	it('ends with the optional model step, which can be skipped, and does not claim success', async () => {
		const { onclose, ondone, rendered } = open();
		await rendered;
		await chooseDocker();
		await next().click();
		await next().click();
		await next().click();

		await expect
			.element(page.getByRole('heading', { name: 'Add a model (optional)' }))
			.toBeVisible();
		await expect.element(page.getByText('Step 4 of 4')).toBeInTheDocument();
		await page.getByRole('button', { name: 'Done' }).click();

		expect(ondone).toHaveBeenCalledWith({
			kind: 'info',
			title: 'Your software is not on TIRA yet',
			description: expect.stringContaining('listed under Submissions')
		});
		expect(onclose).toHaveBeenCalledOnce();
	});

	it('validates the Hugging Face model name when a model is added', async () => {
		await open().rendered;
		await chooseDocker();
		await next().click();
		await next().click();
		await next().click();

		await page.getByRole('switch', { name: /uses a model/ }).click();
		await page.getByRole('radio', { name: /From Hugging Face/ }).click();

		const field = page.getByRole('textbox', { name: 'Hugging Face model' });
		await field.fill('not-valid');
		await expect.element(page.getByText('Use the format organization/model-name.')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Import model' })).toBeDisabled();

		await field.fill('google-bert/bert-base-uncased');
		await expect.element(page.getByRole('button', { name: 'Import model' })).toBeEnabled();
	});

	it('shows the team it submits as', async () => {
		await open().rendered;

		await expect.element(page.getByText('team-a', { exact: true })).toBeVisible();
	});

	it('loads the token only when it is revealed, and hides it until then', async () => {
		const { loadCliToken, rendered } = open();
		await rendered;
		await chooseDocker();

		await expect.element(page.getByText(TOKEN, { exact: true })).not.toBeInTheDocument();
		expect(loadCliToken).not.toHaveBeenCalled();

		await page.getByRole('button', { name: 'Show token' }).click();
		await expect.element(page.getByText(TOKEN, { exact: true })).toBeVisible();
		expect(loadCliToken).toHaveBeenCalledOnce();
	});

	it('reports a failure and loads again on the next click', async () => {
		const loadCliToken = vi
			.fn<() => Promise<string>>()
			.mockRejectedValueOnce(new DataSourceError('server', 'GET /api/token/team-a: HTTP 500'))
			.mockResolvedValueOnce(TOKEN);
		await open({ loadCliToken }).rendered;
		await chooseDocker();

		await page.getByRole('button', { name: 'Show token' }).click();
		await expect.element(page.getByRole('alert')).toMatchTextContent('could not be loaded');

		await page.getByRole('button', { name: 'Show token' }).click();
		await expect.element(page.getByText(TOKEN, { exact: true })).toBeVisible();
		expect(loadCliToken).toHaveBeenCalledTimes(2);
	});

	it('asks to sign in again if the session has ended', async () => {
		const loadCliToken = vi.fn(async (): Promise<string> => {
			throw new DataSourceError('unauthorized', 'GET /api/token/team-a: HTTP 401');
		});
		await open({ loadCliToken }).rendered;
		await chooseDocker();

		await page.getByRole('button', { name: 'Show token' }).click();
		await expect.element(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	});

	it('fills the commands with a dataset of the task', async () => {
		await open().rendered;
		await chooseDocker();
		await next().click();

		await expect
			.element(
				page.getByText('--input-dataset archive-query-log/aql-20230221-training', { exact: false })
			)
			.toBeVisible();
	});

	it('names the dataset of a run in the upload command', async () => {
		await open().rendered;
		await page.getByRole('radio', { name: /^Run upload/ }).click();
		await next().click();
		await page.getByRole('radio', { name: /Via the command line/ }).click();
		await next().click();
		await next().click();

		await page.getByRole('combobox', { name: 'Dataset' }).selectOptions('Test 2023');
		await expect
			.element(
				page.getByText('tira-cli upload --dataset aql-20230514-test --directory YOUR-UPLOAD')
			)
			.toBeVisible();
	});

	it('links the GitHub action of the team', async () => {
		await open().rendered;
		await page.getByRole('radio', { name: /Code submission/ }).click();
		await next().click();
		await page.getByRole('radio', { name: /Via CI\/CD/ }).click();
		await next().click();
		await next().click();

		await expect
			.element(page.getByRole('link', { name: 'Download the ZIP' }))
			.toHaveAttribute('href', 'https://tira.example/template.zip');
	});

	it('names the organizers of the task as contact', async () => {
		await open().rendered;

		await expect
			.element(page.getByRole('link', { name: 'Contact the organizers (Webis)' }))
			.toHaveAttribute('href', expect.stringContaining('username=tira_org_webis'));
	});

	it('imports a Hugging Face model with the last step', async () => {
		const { mountHuggingFaceModel, onclose, rendered } = open();
		await rendered;
		await chooseDocker();
		await next().click();
		await next().click();
		await next().click();
		await page.getByRole('switch', { name: /uses a model/ }).click();
		await page.getByRole('radio', { name: /From Hugging Face/ }).click();
		await page.getByRole('textbox', { name: 'Hugging Face model' }).fill(' org/model ');
		await page.getByRole('button', { name: 'Import model' }).click();

		await expect.poll(() => onclose).toHaveBeenCalledOnce();
		expect(mountHuggingFaceModel).toHaveBeenCalledWith(submitter, task.id, 'org/model');
	});

	describe('upload on the website', () => {
		it('adds a run to a group of the team', async () => {
			const { uploadRun: send, createUploadGroup, ondone, onclose, onsubmitted, rendered } = open();
			await rendered;
			await chooseWebUpload();

			await expect.element(next()).toBeDisabled();
			const groups = page.getByRole('combobox', { name: 'Upload group' });
			await expect.element(groups).not.toMatchTextContent('default upload');
			await groups.selectOptions('BM25');
			await next().click();
			await uploadRun();

			await expect.poll(() => onclose).toHaveBeenCalledOnce();
			expect(createUploadGroup).not.toHaveBeenCalled();
			expect(send).toHaveBeenCalledExactlyOnceWith(submitter, task.id, {
				groupId: '7',
				datasetId: 'aql-20230514-test',
				file: expect.objectContaining({ name: 'run.txt' })
			});
			expect(onsubmitted).toHaveBeenCalledOnce();
			expect(ondone).toHaveBeenCalledWith(
				expect.objectContaining({ kind: 'success', title: 'Run uploaded' })
			);
		});

		it('stays open with the reason if TIRA refuses the run, and creates its group only once', async () => {
			const send = vi
				.fn<SubmissionService['uploadRun']>()
				.mockRejectedValueOnce(new DataSourceError('server', 'The output is not valid'))
				.mockResolvedValueOnce(undefined);
			const { createUploadGroup, ondone, onclose, onsubmitted, rendered } = open({
				groups: [],
				service: { uploadRun: send }
			});
			await rendered;
			await chooseWebUpload();

			await expect
				.element(page.getByText('You have no upload groups yet.', { exact: false }))
				.toBeVisible();
			await page.getByRole('switch', { name: /new approach/ }).click();
			await page.getByRole('textbox', { name: 'Name of the approach' }).fill('My approach');
			await next().click();
			await uploadRun();

			await expect
				.element(page.getByRole('alert'))
				.toMatchTextContent('TIRA did not accept the run. The output is not valid');
			expect(onclose).not.toHaveBeenCalled();
			expect(ondone).not.toHaveBeenCalled();
			// The new group is in the team's list already.
			expect(onsubmitted).toHaveBeenCalledOnce();

			await uploadRun(new File(['fixed'], 'fixed.txt'));
			await expect.poll(() => onclose).toHaveBeenCalledOnce();
			expect(createUploadGroup).toHaveBeenCalledExactlyOnceWith(submitter, task.id, {
				displayName: 'My approach',
				renameTo: undefined
			});
			expect(send.mock.calls.map(([, , { groupId }]) => groupId)).toEqual(['8', '8']);
			expect((send.mock.calls[1][2].file as File).name).toBe('fixed.txt');
		});

		it('reports how an upload ended after the user closed the wizard', async () => {
			let refuse: (reason: unknown) => void = () => {};
			const { ondone, onclose, rendered } = open({
				service: { uploadRun: () => new Promise((_, reject) => (refuse = reject)) }
			});
			const { unmount } = await rendered;
			await chooseWebUpload();
			await page.getByRole('combobox', { name: 'Upload group' }).selectOptions('BM25');
			await next().click();
			await uploadRun();
			await expect.element(page.getByRole('button', { name: 'Uploading…' })).toBeDisabled();

			// Escape closes the dialog, and the page then removes the wizard.
			await unmount();
			await expect.poll(() => onclose).toHaveBeenCalledOnce();
			refuse(new DataSourceError('server', 'The output is not valid'));

			await expect
				.poll(() => ondone)
				.toHaveBeenCalledWith({
					kind: 'error',
					title: 'Run not uploaded',
					description: 'TIRA did not accept the run. The output is not valid'
				});
			expect(onclose).toHaveBeenCalledOnce();
		});

		it('still creates a group if the existing ones could not be loaded', async () => {
			const { loadUploadGroups, rendered } = open();
			loadUploadGroups.mockRejectedValueOnce(new DataSourceError('server', 'HTTP 500'));
			await rendered;
			await chooseWebUpload();

			await expect.element(page.getByRole('alert')).toMatchTextContent('could not be loaded');
			await page.getByRole('switch', { name: /new approach/ }).click();
			await page.getByRole('textbox', { name: 'Name of the approach' }).fill('x');
			await expect.element(next()).toBeEnabled();
			await page.getByRole('switch', { name: /new approach/ }).click();

			await page.getByRole('button', { name: 'Try again' }).click();
			await expect.element(page.getByRole('combobox', { name: 'Upload group' })).toBeVisible();
		});
	});

	describe('settings of the task', () => {
		it('offers only what the organizers accept', async () => {
			await open({ submissionOptions: { channels: ['code', 'runs'] } }).rendered;

			await expect.element(page.getByRole('radio', { name: /Code submission/ })).toBeVisible();
			await expect.element(page.getByRole('radio', { name: /^Run upload/ })).toBeVisible();
			await expect
				.element(page.getByRole('radio', { name: /^Docker image/ }))
				.not.toBeInTheDocument();
		});

		it('asks for the description of the run on the website, if only that is accepted', async () => {
			const {
				uploadRun: send,
				onclose,
				loadUploadGroups,
				rendered
			} = open({
				submissionOptions: {
					channels: ['runs'],
					runUpload: 'described',
					uploadOnWebsiteOnly: true,
					runFields: [
						...DEFAULT_RUN_FIELDS,
						{
							name: 'priority',
							label: 'Priority',
							type: 'select',
							required: true,
							options: [{ value: '1', label: '1 (High)' }]
						},
						{ name: 'code', label: 'Code', type: 'url', required: false }
					]
				}
			});
			await rendered;

			// The only type is chosen already, and how to upload is not asked.
			await next().click();
			await expect.element(page.getByRole('heading', { name: 'Describe your run' })).toBeVisible();
			const name = page.getByRole('textbox', { name: 'Name of your run' });
			await name.fill('ab');
			await expect
				.element(page.getByText('"Name of your run" must have 3 to 19 characters.').first())
				.toBeVisible();
			await name.fill('bm25');
			await page.getByRole('textbox', { name: 'Description' }).fill('BM25 with defaults');
			await expect.element(page.getByText('Choose an option for "Priority".')).toBeVisible();
			await page.getByRole('combobox', { name: 'Priority' }).selectOptions('1 (High)');
			await next().click();
			await uploadRun();

			await expect.poll(() => onclose).toHaveBeenCalledOnce();
			expect(send).toHaveBeenCalledExactlyOnceWith(submitter, task.id, {
				datasetId: 'aql-20230514-test',
				file: expect.objectContaining({ name: 'run.txt' }),
				displayName: 'bm25',
				description: 'BM25 with defaults',
				metadata: {
					run_id: 'bm25',
					description: 'BM25 with defaults',
					priority: '1',
					code: ''
				}
			});
			expect(loadUploadGroups).not.toHaveBeenCalled();
		});

		it('says so if the task accepts nothing', async () => {
			await open({ submissionOptions: { channels: ['models'] } }).rendered;

			await expect.element(page.getByText('Submissions are closed')).toBeVisible();
			await expect.element(next()).toBeDisabled();
		});
	});
});
