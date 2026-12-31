import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { AnonymousSubmissionService } from '#lib/data/anonymous-submission-service.ts';
import type { AnonymousSubmission, UploadGroupDetails } from '#lib/data/model.ts';
import type { Viewer } from '#lib/data/session-service.ts';
import type { SubmitAccess } from '#lib/data/submission-service.ts';
import type { ClaimDeps } from './claim.ts';
import ClaimView from './ClaimView.svelte';

const ID = '00000000-0000-4000-8000-000000000001';
const SUBMISSION: AnonymousSubmission = {
	id: ID,
	datasetId: 'touche-2025-test',
	createdAt: '2025-01-01',
	metadataNames: ['ir-metadata.yml'],
	hasNotebook: true,
	gitRepository: 'https://github.com/example/run'
};
const USER: Viewer = {
	kind: 'user',
	username: 'jessie',
	admin: false,
	teams: ['team-rocket'],
	organizerOf: []
};

interface Setup {
	submission?: AnonymousSubmission | undefined;
	access?: SubmitAccess;
	groups?: UploadGroupDetails[];
	viewer?: Viewer;
	id?: string | undefined;
}

/** Options given as `undefined` stay `undefined` (no upload, no ID), unlike left-out ones. */
function setup(options: Setup = {}) {
	const submission = 'submission' in options ? options.submission : SUBMISSION;
	const id = 'id' in options ? options.id : ID;
	const {
		access = { kind: 'teams', userId: 'jessie', teamIds: ['team-rocket'] },
		groups = [],
		viewer = USER
	} = options;
	const service: AnonymousSubmissionService = {
		getSubmission: vi.fn(async () => submission),
		getMetadata: vi.fn(async () => ({ fields: {}, raw: 'tag: bm25' })),
		claim: vi.fn(async () => 'group-7'),
		getDownloadUrl: (submissionId) => `https://tira.example/v1/anonymous/${submissionId}.zip`,
		getNotebookUrl: (it) => (it.hasNotebook ? 'https://tira.example/notebook.html' : undefined)
	};
	const deps: ClaimDeps = {
		anonymous: async () => service,
		getDataset: vi.fn(async () => ({
			id: 'touche-2025-test',
			name: 'Touché 2025 test',
			task: { id: 'touche-2025', name: 'Touché 2025' }
		})),
		getSubmitAccess: vi.fn(async () => access),
		listUploadGroups: vi.fn(async () => groups)
	};
	const onlookup = vi.fn();
	return {
		service,
		deps,
		onlookup,
		rendered: render(ClaimView, { id, onlookup, deps, viewer, loginHref: '/login?next=%2Fclaim' })
	};
}

describe('ClaimView.svelte', () => {
	it('shows the upload with its dataset, task and links', async () => {
		await setup().rendered;

		await expect.element(page.getByRole('link', { name: 'Touché 2025 test' })).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Touché 2025', exact: true }))
			.toHaveAttribute('href', '/tasks/touche-2025');
		await expect
			.element(page.getByRole('link', { name: 'Download the run' }))
			.toHaveAttribute('href', `https://tira.example/v1/anonymous/${ID}.zip`);
		await expect.element(page.getByRole('link', { name: 'Jupyter notebook' })).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'Git repository' })).toBeVisible();
	});

	it('loads an ir_metadata document when it is opened', async () => {
		const { service, rendered } = setup();
		await rendered;

		await page.getByRole('button', { name: 'ir-metadata.yml' }).click();

		await expect.element(page.getByText('tag: bm25')).toBeVisible();
		expect(service.getMetadata).toHaveBeenCalledWith(ID, 'ir-metadata.yml');
	});

	it('claims the run into a new upload group and links to it', async () => {
		const { service, rendered } = setup();
		await rendered;

		await page.getByRole('textbox', { name: 'Name of the approach' }).fill('BM25');
		await page.getByRole('textbox', { name: 'Description' }).fill('Plain BM25.');
		await page.getByRole('button', { name: 'Claim run' }).click();

		await expect.element(page.getByText(/now belongs to team/)).toBeVisible();
		expect(service.claim).toHaveBeenCalledExactlyOnceWith(
			{ userId: 'jessie', teamId: 'team-rocket' },
			ID,
			{ kind: 'new-group', name: 'BM25', description: 'Plain BM25.', paperUrl: '' }
		);
		await expect
			.element(page.getByRole('link', { name: 'Open your run uploads' }))
			.toHaveAttribute('href', '/tasks/touche-2025/submissions/team-rocket/uploads?group=group-7');
	});

	it('requires a description of a new approach before claiming', async () => {
		const { service, rendered } = setup();
		await rendered;

		await page.getByRole('button', { name: 'Claim run' }).click();

		await expect
			.element(page.getByText('Describe the approach that produced the run.'))
			.toBeVisible();
		expect(service.claim).not.toHaveBeenCalled();
	});

	it('offers the upload groups the team has, for an approach described before', async () => {
		const { service, rendered } = setup({
			groups: [{ id: 'g1', name: 'BM25 runs', imported: false }]
		});
		await rendered;

		await page.getByRole('combobox', { name: 'Upload group' }).selectOptions('g1');
		await page.getByRole('button', { name: 'Claim run' }).click();

		await vi.waitFor(() =>
			expect(service.claim).toHaveBeenCalledWith(expect.anything(), ID, {
				kind: 'existing-group',
				groupId: 'g1'
			})
		);
	});

	it('asks guests to sign in, without the ID in the link', async () => {
		const { deps, rendered } = setup({ viewer: { kind: 'guest' } });
		await rendered;

		await expect
			.element(page.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', '/login?next=%2Fclaim');
		expect(deps.getSubmitAccess).not.toHaveBeenCalled();
	});

	it('sends users without a team to register on the task', async () => {
		await setup({ access: { kind: 'register', userId: 'jessie' } }).rendered;

		await expect.element(page.getByText(/You have no team on/)).toBeVisible();
	});

	it('says when no upload has the ID', async () => {
		await setup({ submission: undefined }).rendered;

		await expect.element(page.getByText(/No upload has this ID/)).toBeVisible();
	});

	it('reports an entered ID, taken out of a pasted link, and refuses other text', async () => {
		const { onlookup, rendered } = setup({ id: undefined });
		await rendered;
		const field = page.getByRole('textbox', { name: 'Ownership ID' });

		await field.fill('not an id');
		await page.getByRole('button', { name: 'Show upload' }).click();
		await expect.element(page.getByText(/This is not an upload ID/)).toBeVisible();

		await field.fill(`https://www.tira.io/claim-submission/${ID}`);
		await page.getByRole('button', { name: 'Show upload' }).click();
		expect(onlookup).toHaveBeenCalledExactlyOnceWith(ID);
	});
});
