import { afterEach, describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Submitter } from '../../submission-service.ts';
import {
	createDemoAnonymousSubmissionService,
	DEMO_UPLOAD_WITH_METADATA,
	DEMO_UPLOAD_WITHOUT_METADATA
} from './demo-anonymous-submission-service.ts';
import { createDemoSessionService } from './demo-session-service.ts';
import { decodeSnapshot } from './snapshot.ts';

const VIEWER = { username: 'demo-user', teams: ['demo-team'], organizerOf: [] };
const SUBMITTER: Submitter = { userId: 'demo-user', teamId: 'demo-team' };

function snapshot({ viewer = VIEWER as unknown, datasets = true } = {}) {
	return decodeSnapshot(
		{
			version: 1,
			tasks: [
				{ id: 'pan-2025', name: 'PAN 2025' },
				{ id: 'ir-lab', name: 'IR Lab', type: 'ir' }
			],
			datasets: datasets
				? [
						{
							id: 'pan-2025-test',
							name: 'PAN test',
							task: { id: 'pan-2025', name: 'PAN 2025' },
							visibility: 'confidential'
						},
						{
							id: 'ir-lab-training',
							name: 'IR Lab training',
							task: { id: 'ir-lab', name: 'IR Lab' },
							visibility: 'public'
						}
					]
				: [],
			...(viewer ? { viewer } : {})
		},
		'f.json'
	);
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

afterEach(async () => {
	await createDemoSessionService(undefined).startLogin('demo', 'state');
});

describe('demo anonymous submission service', () => {
	it('makes up an upload with metadata on an IR dataset and one without', async () => {
		const tira = createDemoAnonymousSubmissionService(snapshot());

		expect(await tira.getSubmission(DEMO_UPLOAD_WITH_METADATA)).toEqual({
			id: DEMO_UPLOAD_WITH_METADATA,
			datasetId: 'ir-lab-training',
			createdAt: '2025-01-15',
			metadataNames: ['ir-metadata.yml'],
			hasNotebook: true,
			gitRepository: 'https://github.com/tira-io/tira/tree/0a1b2c3'
		});
		expect(await tira.getSubmission(` ${DEMO_UPLOAD_WITHOUT_METADATA} `)).toMatchObject({
			datasetId: 'pan-2025-test',
			metadataNames: [],
			hasNotebook: false
		});
		expect(await tira.getSubmission('unknown')).toBeUndefined();
	});

	it('has no uploads without datasets', async () => {
		const tira = createDemoAnonymousSubmissionService(snapshot({ datasets: false }));

		expect(await tira.getSubmission(DEMO_UPLOAD_WITH_METADATA)).toBeUndefined();
	});

	it('serves the metadata of an upload that has it, also to guests', async () => {
		const tira = createDemoAnonymousSubmissionService(snapshot({ viewer: null }));

		const metadata = await tira.getMetadata(DEMO_UPLOAD_WITH_METADATA, 'ir-metadata.yml');
		expect(metadata?.fields).toHaveProperty('method');
		expect(metadata?.raw).toContain('name: BM25');
		expect(await tira.getMetadata(DEMO_UPLOAD_WITH_METADATA, 'other.yml')).toBeUndefined();
		expect(await tira.getMetadata(DEMO_UPLOAD_WITHOUT_METADATA, 'ir-metadata.yml')).toBe(undefined);
	});

	describe('claim', () => {
		it('claims into an existing group or a new one', async () => {
			const tira = createDemoAnonymousSubmissionService(snapshot());

			expect(
				await tira.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, {
					kind: 'existing-group',
					groupId: '7'
				})
			).toBe('7');
			const target = { kind: 'new-group', name: 'BM25', description: '', paperUrl: '' } as const;
			expect(await tira.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, target)).toBe(
				'demo-claimed-group-1'
			);
			// Like the backend, an upload can be claimed again.
			expect(await tira.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, target)).toBe(
				'demo-claimed-group-2'
			);
		});

		it('accepts the default team of the user', async () => {
			const tira = createDemoAnonymousSubmissionService(snapshot());

			expect(
				await tira.claim(
					{ userId: 'demo-user', teamId: 'demo-user-default' },
					DEMO_UPLOAD_WITH_METADATA,
					{ kind: 'existing-group', groupId: '7' }
				)
			).toBe('7');
		});

		it.each([
			['an unknown upload', SUBMITTER, 'nope', 'not-found'],
			[
				'a team of someone else',
				{ userId: 'demo-user', teamId: 'webis' },
				DEMO_UPLOAD_WITH_METADATA,
				'forbidden'
			]
		] as const)('rejects %s', async (_, submitter, id, kind) => {
			const tira = createDemoAnonymousSubmissionService(snapshot());

			expect(
				(await rejection(tira.claim(submitter, id, { kind: 'existing-group', groupId: '7' }))).kind
			).toBe(kind);
		});

		it('rejects a new group without a name and an empty group', async () => {
			const tira = createDemoAnonymousSubmissionService(snapshot());

			expect(
				(
					await rejection(
						tira.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, {
							kind: 'new-group',
							name: ' ',
							description: '',
							paperUrl: ''
						})
					)
				).kind
			).toBe('invalid-data');
			expect(
				(
					await rejection(
						tira.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, {
							kind: 'existing-group',
							groupId: ''
						})
					)
				).kind
			).toBe('invalid-data');
		});

		it('rejects guests: without a viewer and after signing out', async () => {
			const target = { kind: 'existing-group', groupId: '7' } as const;
			const withoutViewer = createDemoAnonymousSubmissionService(snapshot({ viewer: null }));
			expect(
				(await rejection(withoutViewer.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, target))).kind
			).toBe('unauthorized');

			const tira = createDemoAnonymousSubmissionService(snapshot());
			await createDemoSessionService(undefined).logout();
			expect((await rejection(tira.claim(SUBMITTER, DEMO_UPLOAD_WITH_METADATA, target))).kind).toBe(
				'unauthorized'
			);
		});
	});

	it('links nowhere for downloads and notebooks', async () => {
		const tira = createDemoAnonymousSubmissionService(snapshot());
		const withNotebook = (await tira.getSubmission(DEMO_UPLOAD_WITH_METADATA))!;
		const withoutNotebook = (await tira.getSubmission(DEMO_UPLOAD_WITHOUT_METADATA))!;

		expect(tira.getDownloadUrl(DEMO_UPLOAD_WITH_METADATA)).toBe('#demo-anonymous-download');
		expect(tira.getNotebookUrl(withNotebook)).toBe('#demo-anonymous-notebook');
		expect(tira.getNotebookUrl(withoutNotebook)).toBeUndefined();
	});
});
