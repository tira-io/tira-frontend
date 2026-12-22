import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { Fetch } from '../../internal/http.ts';
import type { Submitter } from '../../submission-service.ts';
import { createLegacySubmissionService } from './legacy-submission-service.ts';

const SUBMITTER: Submitter = { userId: 'jonas', teamId: 'team-a' };

function service(fetch: Fetch) {
	return createLegacySubmissionService({ baseUrl: TEST_BASE_URL, fetch });
}

const ok = (context: unknown = {}) => json({ status: 0, context });

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

describe('legacy submission service', () => {
	describe('getSubmitAccess', () => {
		function respond(role: string, teams: string[], task: Record<string, unknown> = {}) {
			return fakeFetch((url) =>
				url.pathname === '/api/role'
					? json({ status: 0, role, csrf: 'c', context: { user_id: 'jonas' } })
					: ok({ task: { task_id: 't', ...task }, user_vms_for_task: teams })
			);
		}

		it('offers the teams the backend allows for the task', async () => {
			const fetch = respond('participant', ['team-a', 'team-b']);

			expect(await service(fetch).getSubmitAccess('t')).toEqual({
				kind: 'teams',
				userId: 'jonas',
				teamIds: ['team-a', 'team-b']
			});
			expect(fetch.paths().sort()).toEqual(['/api/role', '/api/task/t']);
		});

		it('asks a guest to sign in', async () => {
			expect(await service(respond('guest', [])).getSubmitAccess('t')).toEqual({
				kind: 'signed-out'
			});
		});

		it('offers the default team of the user on an open task', async () => {
			expect(await service(respond('user', [])).getSubmitAccess('t')).toEqual({
				kind: 'teams',
				userId: 'jonas',
				teamIds: ['jonas-default']
			});
		});

		it.each([{ require_groups: true }, { restrict_groups: true }])(
			'asks a user without a team to register if the task requires it (%o)',
			async (task) => {
				expect(await service(respond('user', [], task)).getSubmitAccess('t')).toEqual({
					kind: 'register',
					userId: 'jonas'
				});
			}
		);

		it('rejects for a task that does not exist', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname === '/api/role'
					? json({ status: 0, role: 'user', context: { user_id: 'jonas' } })
					: json({ status: 1, message: 'unknown task' })
			);

			expect((await rejection(service(fetch).getSubmitAccess('nope'))).kind).toBe('not-found');
		});
	});

	describe('getCliToken', () => {
		it('asks for the token of the team', async () => {
			const fetch = fakeFetch(() => ok({ token: 'secret' }));

			expect(await service(fetch).getCliToken(SUBMITTER)).toBe('secret');
			expect(fetch.paths()).toEqual(['/api/token/team-a']);
		});

		it('rejects with the backend message if it reports a failure in a 200 response', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'no group for this VM' }));

			expect((await rejection(service(fetch).getCliToken(SUBMITTER))).message).toContain(
				'no group for this VM'
			);
		});

		it('rejects as unauthorized if a guest is redirected to the login page', async () => {
			const fetch = fakeFetch(
				() => new Response('<html>Login</html>', { headers: { 'content-type': 'text/html' } })
			);

			expect((await rejection(service(fetch).getCliToken(SUBMITTER))).kind).toBe('unauthorized');
		});

		it('rejects as forbidden on HTTP 405', async () => {
			const fetch = fakeFetch(() => new Response('', { status: 405 }));

			expect((await rejection(service(fetch).getCliToken(SUBMITTER))).kind).toBe('forbidden');
		});
	});

	describe('createUploadGroup', () => {
		it('encodes the file name and leaves it out if empty', async () => {
			const fetch = fakeFetch(() => ok({ upload: { id: 7 } }));
			const tira = service(fetch);

			await tira.createUploadGroup(SUBMITTER, 't', { renameTo: 'run & result.txt' });
			await tira.createUploadGroup(SUBMITTER, 't', { renameTo: '  ' });

			expect(fetch.urls[0].searchParams.get('rename_to')).toBe('run & result.txt');
			expect(fetch.urls[0].search).toContain('rename_to=run+%26+result.txt');
			expect(fetch.urls[1].search).toBe('');
			expect(fetch.urls[0].pathname).toBe('/task/t/vm/team-a/add_software/upload');
		});

		it('names the group in a second request with the CSRF token', async () => {
			const fetch = fakeFetch((url) => {
				if (url.pathname === '/api/role') return json({ status: 0, csrf: 'csrf-1' });
				return ok({ upload: { id: 7, rename_to: null } });
			});

			const group = await service(fetch).createUploadGroup(SUBMITTER, 't', {
				displayName: ' My approach '
			});

			expect(group).toEqual({ id: '7', displayName: 'My approach', renameTo: undefined });
			const save = fetch.requests.at(-1)!;
			expect(save.method).toBe('POST');
			expect(save.url.pathname).toBe('/task/t/vm/team-a/save_software/upload/7');
			expect(save.headers.get('x-csrftoken')).toBe('csrf-1');
			expect(JSON.parse(String(save.body))).toEqual({
				display_name: 'My approach',
				description: '',
				paper_link: ''
			});
			// The session cookie also reaches an API on another origin of the same site.
			expect(fetch.requests.map((request) => request.credentials)).toEqual(
				fetch.requests.map(() => 'include')
			);
		});

		it('loads a new CSRF token and names the group again if Django refuses the old one', async () => {
			let issued = 0;
			const fetch = fakeFetch((url, request) => {
				if (url.pathname === '/api/role') return json({ status: 0, csrf: `csrf-${++issued}` });
				if (url.pathname.includes('save_software')) {
					return request.headers.get('x-csrftoken') === 'csrf-2'
						? ok()
						: new Response('<h1>CSRF verification failed.</h1>', { status: 403 });
				}
				return ok({ upload: { id: 7 } });
			});

			const group = await service(fetch).createUploadGroup(SUBMITTER, 't', { displayName: 'x' });

			expect(group.displayName).toBe('x');
			expect(fetch.paths().filter((path) => path === '/api/role')).toHaveLength(2);
		});

		it('reports which group exists if naming it fails', async () => {
			const fetch = fakeFetch((url) => {
				if (url.pathname === '/api/role') return json({ status: 0, csrf: 'c' });
				if (url.pathname.includes('save_software')) return json({ status: 1, message: 'nope' });
				return ok({ upload: { id: 7 } });
			});

			const error = await rejection(
				service(fetch).createUploadGroup(SUBMITTER, 't', { displayName: 'x' })
			);

			expect(error.message).toContain('group 7 was created');
		});

		it('rejects if the response has no group', async () => {
			const fetch = fakeFetch(() => ok({}));

			expect((await rejection(service(fetch).createUploadGroup(SUBMITTER, 't'))).kind).toBe(
				'invalid-response'
			);
		});
	});

	describe('uploadRun', () => {
		it('posts the file as multipart form data', async () => {
			const fetch = fakeFetch(() => json({ status: 0, started_evaluation: false }));

			await service(fetch).uploadRun(SUBMITTER, 't', {
				groupId: '7',
				datasetId: 'd 1',
				file: new Blob(['run'], { type: 'text/plain' }),
				displayName: 'v1',
				metadata: { a: 1 }
			});

			const request = fetch.requests[0];
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe('/task/t/vm/team-a/upload/d%201/7');
			const form = request.body as FormData;
			expect(form.get('display_name')).toBe('v1');
			expect(form.get('upload_metadata')).toBe('{"a":1}');
			expect(await (form.get('file') as Blob).text()).toBe('run');
			expect(request.headers.has('content-type')).toBe(false);
		});

		it('lets the backend create a group for a run that belongs to none', async () => {
			const fetch = fakeFetch(() => json({ status: 0 }));

			await service(fetch).uploadRun(SUBMITTER, 't', {
				datasetId: 'd',
				file: new File(['run'], 'run.txt'),
				displayName: 'bm25',
				description: 'BM25 with defaults',
				metadata: { run_id: 'bm25', description: 'BM25 with defaults' }
			});

			const request = fetch.requests[0];
			expect(request.url.pathname).toBe('/task/t/vm/team-a/upload/d/new-submission');
			const form = request.body as FormData;
			expect(form.get('display_name')).toBe('bm25');
			expect(form.get('description')).toBe('BM25 with defaults');
			expect((form.get('file') as File).name).toBe('run.txt');
		});

		it('rejects if the backend rejects the file in a 200 response', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'wrong format' }));

			const error = await rejection(
				service(fetch).uploadRun(SUBMITTER, 't', {
					groupId: '7',
					datasetId: 'd',
					file: new Blob([])
				})
			);

			expect(error.message).toContain('wrong format');
		});
	});

	describe('mountHuggingFaceModel', () => {
		it('replaces the slash of the model name', async () => {
			const fetch = fakeFetch(() => ok({ hf_model_available: true }));

			await service(fetch).mountHuggingFaceModel(SUBMITTER, 't', 'google-bert/bert-base-uncased');

			expect(fetch.paths()).toEqual([
				'/api/huggingface_model_mounts/vm/team-a/google-bert--bert-base-uncased'
			]);
		});

		it('rejects an invalid name without asking the backend to download anything', async () => {
			const fetch = fakeFetch(() => ok({ hf_model_available: true }));

			expect(
				(await rejection(service(fetch).mountHuggingFaceModel(SUBMITTER, 't', '../etc/passwd')))
					.kind
			).toBe('invalid-data');
			expect(fetch.urls).toEqual([]);
		});

		it('rejects if the model is not available', async () => {
			const fetch = fakeFetch(() => ok({ hf_model_available: false }));

			expect(
				(await rejection(service(fetch).mountHuggingFaceModel(SUBMITTER, 't', 'org/model'))).message
			).toContain('not available');
		});
	});

	it('builds the URL of the action template without a request', () => {
		const fetch = fakeFetch(() => ok());

		expect(service(fetch).getActionTemplateUrl(SUBMITTER, 'my task')).toBe(
			`${TEST_BASE_URL}/data-download/git-repo-template/team-a/my%20task.zip`
		);
		expect(fetch.urls).toEqual([]);
	});
});
