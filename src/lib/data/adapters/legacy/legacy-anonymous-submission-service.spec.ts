import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { AnonymousSubmission } from '../../model.ts';
import type { Submitter } from '../../submission-service.ts';
import { createLegacyAnonymousSubmissionService } from './legacy-anonymous-submission-service.ts';

const UUID = '3f2b8c1e-9d4a-4e7b-a1c2-5d6e7f8a9b0c';
const SUBMITTER: Submitter = { userId: 'jonas', teamId: 'team a' };

function service(fetch: Fetch, baseUrl = TEST_BASE_URL) {
	return createLegacyAnonymousSubmissionService({ baseUrl, fetch });
}

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

/** `HttpResponseServerError(json.dumps(...))`: a JSON string with Django's default content type. */
const serverError = (message: string) =>
	new Response(JSON.stringify({ status: 1, message }), {
		status: 500,
		headers: { 'content-type': 'text/html; charset=utf-8' }
	});

/** `read_anonymous_submission` for an upload with ir_metadata and a notebook. */
const WITH_METADATA = {
	uuid: UUID,
	dataset_id: 'msmarco-passage-trec-dl-2019-judged-20230107-training',
	created: '2024-11-05',
	has_metadata: true,
	metadata_git_repo: 'https://github.com/webis-de/example/tree/0a1b2c3/run.py',
	metadata_has_notebook: true,
	available_metadata: ['ir-metadata.yml', 'run.txt']
};

describe('legacy anonymous submission service', () => {
	describe('getSubmission', () => {
		it('decodes an upload with metadata', async () => {
			const fetch = fakeFetch(() => json(WITH_METADATA));

			expect(await service(fetch).getSubmission(` ${UUID} `)).toEqual({
				id: UUID,
				datasetId: 'msmarco-passage-trec-dl-2019-judged-20230107-training',
				createdAt: '2024-11-05',
				metadataNames: ['ir-metadata.yml', 'run.txt'],
				hasNotebook: true,
				gitRepository: 'https://github.com/webis-de/example/tree/0a1b2c3/run.py'
			});
			expect(fetch.paths()).toEqual([`/v1/anonymous/${UUID}`]);
		});

		it('decodes an upload without metadata, whose metadata fields are left out', async () => {
			const fetch = fakeFetch(() =>
				json({ uuid: UUID, dataset_id: 'd', created: '2024-11-05', has_metadata: false })
			);

			expect(await service(fetch).getSubmission(UUID)).toEqual({
				id: UUID,
				datasetId: 'd',
				createdAt: '2024-11-05',
				metadataNames: [],
				hasNotebook: false,
				gitRepository: undefined
			});
		});

		it('drops a repository that is not an http(s) URL', async () => {
			const fetch = fakeFetch(() =>
				json({ ...WITH_METADATA, metadata_git_repo: 'git@github.com/x', available_metadata: null })
			);

			const submission = await service(fetch).getSubmission(UUID);
			expect(submission?.gitRepository).toBeUndefined();
			expect(submission?.metadataNames).toEqual([]);
		});

		it('resolves undefined for an unknown upload (HTTP 500 with a message)', async () => {
			const fetch = fakeFetch(() => serverError(`Run with uuid ${UUID} does not exist.`));

			expect(await service(fetch).getSubmission(UUID)).toBeUndefined();
		});

		it.each(['', '  ', `${UUID}.zip`, '../role', 'a/b'])(
			'resolves undefined for %j without a request',
			async (id) => {
				const fetch = fakeFetch(() => json(WITH_METADATA));

				expect(await service(fetch).getSubmission(id)).toBeUndefined();
				expect(fetch.requests).toHaveLength(0);
			}
		);

		it('rejects on other server errors and keeps the ID out of the message', async () => {
			const fetch = fakeFetch(() => new Response('<h1>Server Error (500)</h1>', { status: 500 }));

			const error = await rejection(service(fetch).getSubmission(UUID));

			expect(error.kind).toBe('server');
			expect(error.message).not.toContain(UUID);
			expect(error.message).toContain('/v1/anonymous/3f2b…9b0c');
		});

		it('keeps the ID out of messages about invalid responses', async () => {
			const fetch = fakeFetch(() => json({ uuid: UUID, created: '2024-11-05' }));

			const error = await rejection(service(fetch).getSubmission(UUID));

			expect(error.kind).toBe('invalid-response');
			expect(error.message).toContain('dataset_id');
			expect(error.message).not.toContain(UUID);
		});

		it('keeps the ID out of messages about failed requests', async () => {
			const fetch = fakeFetch(() => Promise.reject(new TypeError('Failed to fetch')));

			const error = await rejection(service(fetch).getSubmission(UUID));

			expect(error.kind).toBe('network');
			expect(error.message).not.toContain(UUID);
		});
	});

	describe('getMetadata', () => {
		/** `reorganize_metadata`'s answer. */
		const METADATA = {
			metadata: {
				method: { retrieval: [{ name: 'bm25' }] },
				platform: { hardware: { cpu: { model: 'AMD EPYC' } } },
				resources: { cpu: { process: [{ x: 0, y: 12.5 }] } }
			},
			raw_metadata: 'method:\n  retrieval:\n  - name: bm25\n',
			status: '0'
		};

		it('decodes the reorganized metadata and its YAML', async () => {
			const fetch = fakeFetch(() => json(METADATA));

			expect(await service(fetch).getMetadata(UUID, 'ir-metadata.yml')).toEqual({
				fields: METADATA.metadata,
				raw: METADATA.raw_metadata
			});
			expect(fetch.paths()).toEqual([`/v1/anonymous/view/${UUID}/metadata/ir-metadata.yml`]);
		});

		it('encodes the document name', async () => {
			const fetch = fakeFetch(() => json(METADATA));

			await service(fetch).getMetadata(UUID, 'run 1/meta.yml');

			expect(fetch.urls[0].pathname).toBe(`/v1/anonymous/view/${UUID}/metadata/run%201%2Fmeta.yml`);
		});

		it.each(['Metadata with name x does not exist.', `Run with uuid ${UUID} does not exist.`])(
			'resolves undefined if the backend says: %s',
			async (message) => {
				expect(await service(fakeFetch(() => serverError(message))).getMetadata(UUID, 'x')).toBe(
					undefined
				);
			}
		);

		it('rejects metadata that is not an object', async () => {
			const fetch = fakeFetch(() => json({ metadata: 'oops', raw_metadata: '' }));

			expect((await rejection(service(fetch).getMetadata(UUID, 'x'))).kind).toBe(
				'invalid-response'
			);
		});
	});

	describe('claim', () => {
		it('claims into an existing upload group without the CSRF token (DRF view)', async () => {
			const fetch = fakeFetch(() => json({ upload_group: '17', status: '0' }));

			expect(
				await service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '17' })
			).toBe('17');

			const [request] = fetch.requests;
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe(`/v1/anonymous/claim/team%20a/${UUID}`);
			expect(request.headers.get('x-csrftoken')).toBeNull();
			expect(request.credentials).toBe('include');
			expect(JSON.parse(String(request.body))).toEqual({ upload_group: '17' });
		});

		it('claims into a new group with all three fields and reads its numeric ID', async () => {
			const fetch = fakeFetch(() => json({ upload_group: 42, status: '0' }));

			const group = await service(fetch).claim(SUBMITTER, UUID, {
				kind: 'new-group',
				name: ' BM25 baseline ',
				description: 'PyTerrier BM25',
				paperUrl: ''
			});

			expect(group).toBe('42');
			expect(JSON.parse(String(fetch.requests[0].body))).toEqual({
				display_name: 'BM25 baseline',
				description: 'PyTerrier BM25',
				paper_link: ''
			});
		});

		it('rejects an unknown upload as not found', async () => {
			const fetch = fakeFetch(() => serverError(`Run with uuid ${UUID} does not exist.`));

			const error = await rejection(
				service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '1' })
			);

			expect(error.kind).toBe('not-found');
			expect(error.message).not.toContain(UUID);
		});

		it('rejects an ID the legacy routes cannot address without a request', async () => {
			const fetch = fakeFetch(() => json({}));

			expect(
				(
					await rejection(
						service(fetch).claim(SUBMITTER, 'a/b', { kind: 'existing-group', groupId: '1' })
					)
				).kind
			).toBe('not-found');
			expect(fetch.requests).toHaveLength(0);
		});

		it('rejects with the message of a failed format check (HTTP 500 with a JSON string)', async () => {
			const fetch = fakeFetch(() => serverError('The run file is not in TREC format.'));

			const error = await rejection(
				service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '1' })
			);

			expect(error.kind).toBe('server');
			expect(error.message).toContain('The run file is not in TREC format.');
		});

		it('rejects a failure reported with status 1 in HTTP 200', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'nope' }));

			expect(
				(
					await rejection(
						service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '1' })
					)
				).message
			).toContain('nope');
		});

		it('rejects as forbidden on HTTP 405 and as unauthorized for the login page', async () => {
			const target = { kind: 'existing-group', groupId: '1' } as const;
			const forbidden = fakeFetch(() => new Response('', { status: 405 }));
			const login = fakeFetch(
				() => new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } })
			);

			expect((await rejection(service(forbidden).claim(SUBMITTER, UUID, target))).kind).toBe(
				'forbidden'
			);
			expect((await rejection(service(login).claim(SUBMITTER, UUID, target))).kind).toBe(
				'unauthorized'
			);
		});

		it('rejects an answer without an upload group', async () => {
			const fetch = fakeFetch(() => json({ status: '0' }));

			expect(
				(
					await rejection(
						service(fetch).claim(SUBMITTER, UUID, { kind: 'existing-group', groupId: '1' })
					)
				).kind
			).toBe('invalid-response');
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

		it('builds the ZIP URL without a request', () => {
			const fetch = fakeFetch(() => json({}));

			expect(service(fetch).getDownloadUrl(UUID)).toBe(`${TEST_BASE_URL}/v1/anonymous/${UUID}.zip`);
			expect(fetch.requests).toHaveLength(0);
		});

		it('builds the notebook URL only for uploads with a notebook', () => {
			const tira = service(
				fakeFetch(() => json({})),
				''
			);

			expect(tira.getNotebookUrl(submission)).toBe(
				`/v1/anonymous/view/${UUID}/jupyter-notebook.html`
			);
			expect(tira.getNotebookUrl({ ...submission, hasNotebook: false })).toBeUndefined();
		});
	});
});
