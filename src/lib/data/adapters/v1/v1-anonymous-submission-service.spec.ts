import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { AnonymousSubmission } from '../../model.ts';
import type { Submitter } from '../../submission-service.ts';
import { createV1AnonymousSubmissionService } from './v1-anonymous-submission-service.ts';

const UUID = '3f2b8c1e-9d4a-4e7b-a1c2-5d6e7f8a9b0c';
const SUBMITTER: Submitter = { userId: 'jonas', teamId: 'team-a' };

function service(fetch: Fetch) {
	return createV1AnonymousSubmissionService({ baseUrl: TEST_BASE_URL, fetch });
}

function api(handler: (url: URL, request: RecordedRequest) => Response) {
	return fakeFetch((url, request) =>
		url.pathname === '/v1/auth/csrf' ? json({ csrfToken: 'csrf-1' }) : handler(url, request)
	);
}

const writes = (fetch: ReturnType<typeof api>) =>
	fetch.requests.filter((request) => request.url.pathname !== '/v1/auth/csrf');

const problem = (status: number, detail: string) =>
	new Response(JSON.stringify({ title: 'Problem', detail }), {
		status,
		headers: { 'content-type': 'application/problem+json' }
	});

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

/** PROPOSAL C1's answer. */
const UPLOAD = {
	id: UUID,
	datasetId: 'msmarco-passage-trec-dl-2019-judged-20230107-training',
	taskId: 'ir-benchmarks',
	createdAt: '2024-11-05',
	metadataNames: ['ir-metadata.yml'],
	hasNotebook: true,
	gitRepository: 'https://github.com/webis-de/example/tree/0a1b2c3'
};

describe('v1 anonymous submission service (proposed endpoints)', () => {
	describe('getSubmission', () => {
		it('decodes the upload', async () => {
			const fetch = fakeFetch(() => json(UPLOAD));

			expect(await service(fetch).getSubmission(` ${UUID} `)).toEqual({
				id: UUID,
				datasetId: 'msmarco-passage-trec-dl-2019-judged-20230107-training',
				createdAt: '2024-11-05',
				metadataNames: ['ir-metadata.yml'],
				hasNotebook: true,
				gitRepository: 'https://github.com/webis-de/example/tree/0a1b2c3'
			});
			expect(fetch.paths()).toEqual([`/v1/anonymous-uploads/${UUID}`]);
			expect(fetch.requests[0].credentials).toBe('include');
		});

		it('defaults missing lists and flags', async () => {
			const fetch = fakeFetch(() => json({ id: UUID, datasetId: 'd', createdAt: '2024-11-05' }));

			expect(await service(fetch).getSubmission(UUID)).toMatchObject({
				metadataNames: [],
				hasNotebook: false,
				gitRepository: undefined
			});
		});

		it('resolves undefined on 404, and for an empty ID without a request', async () => {
			const fetch = fakeFetch(() => problem(404, 'No such upload'));
			const tira = service(fetch);

			expect(await tira.getSubmission(UUID)).toBeUndefined();
			expect(await tira.getSubmission('  ')).toBeUndefined();
			expect(fetch.requests).toHaveLength(1);
		});

		it('encodes the ID', async () => {
			const fetch = fakeFetch(() => problem(404, 'No such upload'));

			await service(fetch).getSubmission('a/b?c');

			expect(fetch.urls[0].pathname).toBe('/v1/anonymous-uploads/a%2Fb%3Fc');
		});

		it('rejects other failures and keeps the ID out of the message and problem', async () => {
			const fetch = fakeFetch(() => problem(500, `Upload ${UUID} is broken`));

			const error = await rejection(service(fetch).getSubmission(UUID));

			expect(error.kind).toBe('server');
			expect(error.message).not.toContain(UUID);
			expect(error.message).toContain('3f2b…9b0c');
			expect(error.problem?.detail).toBe('Upload 3f2b…9b0c is broken');
		});
	});

	describe('getMetadata', () => {
		it('decodes the metadata and its YAML', async () => {
			const fetch = fakeFetch(() =>
				json({ metadata: { method: { retrieval: 'bm25' } }, rawMetadata: 'method: …' })
			);

			expect(await service(fetch).getMetadata(UUID, 'ir metadata.yml')).toEqual({
				fields: { method: { retrieval: 'bm25' } },
				raw: 'method: …'
			});
			expect(fetch.urls[0].pathname).toBe(
				`/v1/anonymous-uploads/${UUID}/metadata/ir%20metadata.yml`
			);
		});

		it('resolves undefined on 404', async () => {
			expect(
				await service(fakeFetch(() => problem(404, 'No document'))).getMetadata(UUID, 'x')
			).toBeUndefined();
		});

		it('rejects an answer without metadata', async () => {
			const fetch = fakeFetch(() => json({ rawMetadata: '' }));

			expect((await rejection(service(fetch).getMetadata(UUID, 'x'))).kind).toBe(
				'invalid-response'
			);
		});
	});

	describe('claim', () => {
		it('claims into an existing group, naming the team in the body', async () => {
			const fetch = api(() => json({ uploadGroupId: '17', runId: 'r' }, 201));

			expect(
				await service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '17' })
			).toBe('17');

			const [request] = writes(fetch);
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe(`/v1/anonymous-uploads/${UUID}/claims`);
			expect(request.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(JSON.parse(String(request.body))).toEqual({ teamId: 'team-a', uploadGroupId: '17' });
		});

		it('claims into a new group described in the body', async () => {
			const fetch = api(() => json({ uploadGroupId: '18' }, 201));

			await service(fetch).claim(SUBMITTER, UUID, {
				kind: 'new-group',
				name: ' BM25 ',
				description: 'Baseline',
				paperUrl: ' '
			});

			expect(JSON.parse(String(writes(fetch)[0].body))).toEqual({
				teamId: 'team-a',
				uploadGroup: { name: 'BM25', description: 'Baseline' }
			});
		});

		it.each([
			[401, 'unauthorized'],
			[403, 'forbidden'],
			[404, 'not-found'],
			[409, 'server'],
			[422, 'server']
		])('maps HTTP %i to %s without showing the ID', async (status, kind) => {
			const fetch = api(() => problem(status, 'No'));

			const error = await rejection(
				service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '1' })
			);

			expect(error.kind).toBe(kind);
			expect(error.message).not.toContain(UUID);
		});

		it('rejects an empty ID without a request', async () => {
			const fetch = api(() => json({}));

			expect(
				(
					await rejection(
						service(fetch).claim(SUBMITTER, ' ', { kind: 'existing-group', groupId: '1' })
					)
				).kind
			).toBe('not-found');
			expect(fetch.requests).toHaveLength(0);
		});
	});

	describe('links', () => {
		const submission: AnonymousSubmission = {
			id: UUID,
			datasetId: 'd',
			createdAt: '2024-11-05',
			metadataNames: [],
			hasNotebook: true
		};

		it('builds the ZIP and notebook URLs without a request', () => {
			const fetch = fakeFetch(() => json({}));
			const tira = service(fetch);

			expect(tira.getDownloadUrl(UUID)).toBe(
				`${TEST_BASE_URL}/v1/anonymous-uploads/${UUID}/files.zip`
			);
			expect(tira.getNotebookUrl(submission)).toBe(
				`${TEST_BASE_URL}/v1/anonymous-uploads/${UUID}/notebook.html`
			);
			expect(tira.getNotebookUrl({ ...submission, hasNotebook: false })).toBeUndefined();
			expect(fetch.requests).toHaveLength(0);
		});
	});
});
