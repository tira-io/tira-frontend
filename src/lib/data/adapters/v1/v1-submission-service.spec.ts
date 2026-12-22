import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { Fetch } from '../../internal/http.ts';
import type { Submitter } from '../../submission-service.ts';
import { createV1SubmissionService } from './v1-submission-service.ts';

const SUBMITTER: Submitter = { userId: 'jonas', teamId: 'team-a' };

function service(fetch: Fetch) {
	return createV1SubmissionService({ baseUrl: TEST_BASE_URL, fetch });
}

/** A fake API that hands out the CSRF token (PROPOSAL A4) and answers everything else with `handler`. */
function api(handler: (url: URL, request: RecordedRequest) => Response) {
	return fakeFetch((url, request) =>
		url.pathname === '/v1/auth/csrf' ? json({ csrfToken: 'csrf-1' }) : handler(url, request)
	);
}

/** The requests apart from fetching the CSRF token. */
const writes = (fetch: ReturnType<typeof api>) =>
	fetch.requests.filter((request) => request.url.pathname !== '/v1/auth/csrf');

const problem = (status: number, detail: string) =>
	new Response(JSON.stringify({ title: 'Problem', detail }), {
		status,
		headers: { 'content-type': 'application/problem+json' }
	});

describe('v1 submission service (proposed endpoints)', () => {
	describe('getSubmitAccess', () => {
		const respond = (teams: string[]) =>
			fakeFetch((url) =>
				url.pathname === '/v1/user' ? json({ username: 'jonas', groups: [] }) : json({ teams })
			);

		it('offers the teams the backend allows for the task', async () => {
			const fetch = respond(['team-a', 'jonas-default']);

			expect(await service(fetch).getSubmitAccess('t')).toEqual({
				kind: 'teams',
				userId: 'jonas',
				teamIds: ['team-a', 'jonas-default']
			});
			expect(fetch.paths().sort()).toEqual(['/v1/tasks/t/teams', '/v1/user']);
		});

		it('asks a user without an allowed team to register', async () => {
			expect(await service(respond([])).getSubmitAccess('t')).toEqual({
				kind: 'register',
				userId: 'jonas'
			});
		});

		it('asks a guest to sign in', async () => {
			const guest = fakeFetch(() => problem(401, 'Sign in'));

			expect(await service(guest).getSubmitAccess('t')).toEqual({ kind: 'signed-out' });
		});

		it('rejects on other failures', async () => {
			const fetch = fakeFetch(() => problem(500, 'Boom'));

			await expect(service(fetch).getSubmitAccess('t')).rejects.toMatchObject({
				kind: 'server'
			});
		});
	});

	it('creates a token with a POST, not a GET', async () => {
		const fetch = api(() => json({ token: 'secret' }, 201));

		expect(await service(fetch).getCliToken(SUBMITTER)).toBe('secret');
		expect(writes(fetch)[0].method).toBe('POST');
		expect(fetch.paths()).toEqual(['/v1/auth/csrf', '/v1/user/tokens']);
	});

	it('creates an upload group as a private submission of type upload', async () => {
		const fetch = api(() => json({ id: '7', displayName: 'My approach' }, 201));

		const group = await service(fetch).createUploadGroup(SUBMITTER, 't', {
			displayName: ' My approach ',
			renameTo: ''
		});

		expect(group).toEqual({ id: '7', displayName: 'My approach', renameTo: undefined });
		expect(writes(fetch)[0].url.pathname).toBe('/v1/tasks/t/submissions');
		expect(JSON.parse(String(writes(fetch)[0].body))).toEqual({
			action: 'create',
			teamId: SUBMITTER.teamId,
			submission: { type: 'upload', visibility: 'private', displayName: 'My approach' }
		});
	});

	it('uploads a run as multipart form data to the submission', async () => {
		const fetch = api(() => new Response(null, { status: 202 }));

		await service(fetch).uploadRun(SUBMITTER, 't', {
			groupId: '7',
			datasetId: 'd',
			file: new Blob(['run'])
		});

		const request = writes(fetch)[0];
		expect(request.url.pathname).toBe('/v1/tasks/t/submissions/7/runs');
		expect(request.headers.get('x-csrftoken')).toBe('csrf-1');
		expect(request.credentials).toBe('include');
		expect((request.body as FormData).get('datasetId')).toBe('d');
	});

	it('creates a group for a run that belongs to none', async () => {
		const fetch = api((url) =>
			url.pathname.endsWith('/runs')
				? new Response(null, { status: 202 })
				: json({ id: 'g1', displayName: 'bm25' }, 201)
		);

		await service(fetch).uploadRun(SUBMITTER, 't', {
			datasetId: 'd',
			file: new Blob(['run']),
			displayName: 'bm25'
		});

		const [create, upload] = writes(fetch);
		expect(JSON.parse(String(create.body))).toMatchObject({
			submission: { type: 'upload', displayName: 'bm25' }
		});
		expect(upload.url.pathname).toBe('/v1/tasks/t/submissions/g1/runs');
	});

	it('shows the problem detail of a rejected upload', async () => {
		const fetch = api(() => problem(422, 'The run file is not valid'));

		await expect(
			service(fetch).uploadRun(SUBMITTER, 't', { groupId: '7', datasetId: 'd', file: new Blob([]) })
		).rejects.toThrow('The run file is not valid');
	});

	it('requests a Hugging Face model by its name and does not wait for the download', async () => {
		const fetch = api(() => new Response(null, { status: 202 }));

		await service(fetch).mountHuggingFaceModel(SUBMITTER, 't', ' org/model ');

		expect(writes(fetch)[0].url.pathname).toBe('/v1/tasks/t/models');
		expect(JSON.parse(String(writes(fetch)[0].body))).toEqual({
			source: 'huggingface',
			name: 'org/model'
		});
	});

	it('takes the CSRF token from the API, never from a cookie', async () => {
		const fetch = api(() => new Response(null, { status: 202 }));
		const submissions = service(fetch);

		await submissions.mountHuggingFaceModel(SUBMITTER, 't', 'org/model');
		await submissions.mountHuggingFaceModel(SUBMITTER, 't', 'org/other');

		expect(writes(fetch).map((request) => request.headers.get('x-csrftoken'))).toEqual([
			'csrf-1',
			'csrf-1'
		]);
		expect(fetch.paths().filter((path) => path === '/v1/auth/csrf')).toHaveLength(1);
	});

	it('rejects an invalid model name locally', async () => {
		const fetch = fakeFetch(() => new Response(null, { status: 202 }));

		const error = await service(fetch)
			.mountHuggingFaceModel(SUBMITTER, 't', 'nonsense')
			.catch((reason: unknown) => reason);

		expect(error).toBeInstanceOf(DataSourceError);
		expect(fetch.urls).toEqual([]);
	});

	it('builds the URL of the action template without a request', () => {
		const fetch = fakeFetch(() => new Response(null));

		expect(service(fetch).getActionTemplateUrl(SUBMITTER, 't')).toBe(
			`${TEST_BASE_URL}/v1/tasks/t/templates/github-action.zip`
		);
		expect(fetch.urls).toEqual([]);
	});
});
