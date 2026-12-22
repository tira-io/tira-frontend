import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL, type RecordedRequest } from '../../internal/testing.ts';
import type { RunRef } from '../../model.ts';
import { createV1RunService } from './v1-run-service.ts';

const RUN: RunRef = { team: 'team-a', datasetId: 'dataset-1', runId: 'run/1' };

function service(fetch: Fetch) {
	return createV1RunService({ baseUrl: TEST_BASE_URL, fetch });
}

/** A fake API that hands out the CSRF token (PROPOSAL A4) and answers everything else with `handler`. */
function api(handler: (url: URL, request: RecordedRequest) => Response) {
	return fakeFetch((url, request) =>
		url.pathname === '/v1/auth/csrf' ? json({ csrfToken: 'csrf-1' }) : handler(url, request)
	);
}

/** The requests apart from fetching the CSRF token. */
const calls = (fetch: ReturnType<typeof api>) =>
	fetch.requests.filter((request) => request.url.pathname !== '/v1/auth/csrf');

const problem = (status: number, detail: string) =>
	new Response(JSON.stringify({ title: 'Problem', status, detail }), {
		status,
		headers: { 'content-type': 'application/problem+json' }
	});
const noContent = () => new Response(null, { status: 204 });

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

const REVIEW = {
	state: 'valid',
	noErrors: true,
	missingOutput: false,
	extraneousOutput: false,
	invalidOutput: false,
	hasErrorOutput: false,
	otherErrors: false,
	comment: 'Fine.',
	published: true,
	blinded: false,
	reviewer: 'maik',
	reviewedAt: '2024-01-16T10:00:00Z'
};

describe('v1 run service (proposed endpoints)', () => {
	describe('listTeamRuns (R1, V22)', () => {
		const BODY = {
			measures: [
				{ key: 'nDCG@10', label: 'nDCG@10', better: 'higher' },
				{ key: 'runtime', label: 'Runtime (s)' }
			],
			runs: [
				{
					runId: '2024-01-15-10-20-30',
					datasetId: 'dataset-1',
					team: { id: 'team-a', name: 'Team A', url: 'https://www.tira.io/g/tira_vm_team-a' },
					approach: 'BM25',
					submission: 'software',
					review: 'valid',
					published: true,
					blinded: false,
					ownedByViewer: true,
					scores: { 'nDCG@10': 0.43, runtime: 12, other: 1 },
					links: {
						download: '/v1/runs/2024-01-15-10-20-30.zip',
						results: '/v1/runs/2024-01-15-11-00-00.zip',
						code: 'javascript:alert(1)'
					},
					reviewComment: 'Fine.',
					metadataNames: ['ir-metadata.yml', 'ir-metadata.yml']
				},
				{ runId: 'broken' }
			]
		};

		it('filters the evaluations of the task by team and software', async () => {
			const fetch = fakeFetch(() => json(BODY));

			const runs = await service(fetch).listTeamRuns('task 1', 'team-a', {
				kind: 'software',
				softwareId: 's 1'
			});

			expect(fetch.urls[0].pathname).toBe('/v1/tasks/task%201/evaluations');
			expect(Object.fromEntries(fetch.urls[0].searchParams)).toEqual({
				'filter[vmId]': 'team-a',
				'filter[softwareId]': 's 1'
			});
			expect(fetch.requests[0].credentials).toBe('include');
			expect(runs).toEqual({
				measures: [
					{ key: 'nDCG@10', label: 'nDCG@10', better: 'higher' },
					{ key: 'runtime', label: 'Runtime (s)', better: 'lower' }
				],
				entries: [
					{
						id: 'team-a:2024-01-15-10-20-30',
						runId: '2024-01-15-10-20-30',
						datasetId: 'dataset-1',
						team: { id: 'team-a', name: 'Team A', url: 'https://forum.tira.io/g/tira_vm_team-a' },
						approach: 'BM25',
						submission: 'software',
						review: 'valid',
						published: true,
						blinded: false,
						ownedByViewer: true,
						scores: { 'nDCG@10': 0.43, runtime: 12 },
						links: {
							download: `${TEST_BASE_URL}/v1/runs/2024-01-15-10-20-30.zip`,
							results: `${TEST_BASE_URL}/v1/runs/2024-01-15-11-00-00.zip`
						},
						reviewComment: 'Fine.',
						metadataNames: ['ir-metadata.yml']
					}
				]
			});
		});

		it('filters by upload group or by all uploads', async () => {
			const fetch = fakeFetch(() => json({ measures: [], runs: [] }));
			const tira = service(fetch);

			await tira.listTeamRuns('t', 'team-a', { kind: 'upload-group', groupId: 'g1' });
			await tira.listTeamRuns('t', 'team-a', { kind: 'all-uploads' });

			expect(fetch.paths()).toEqual([
				'/v1/tasks/t/evaluations?filter[vmId]=team-a&filter[uploadGroupId]=g1',
				'/v1/tasks/t/evaluations?filter[vmId]=team-a&filter[submissionType]=upload'
			]);
		});

		it('is empty on 204', async () => {
			expect(
				await service(fakeFetch(noContent)).listTeamRuns('t', 'x', { kind: 'all-uploads' })
			).toEqual({ measures: [], entries: [] });
		});

		it.each([
			[401, 'unauthorized'],
			[403, 'forbidden'],
			[404, 'not-found']
		])('rejects HTTP %i as %s with the problem detail', async (status, kind) => {
			const fetch = fakeFetch(() => problem(status, 'Not your team'));

			const error = await rejection(service(fetch).listTeamRuns('t', 'x', { kind: 'all-uploads' }));
			expect(error.kind).toBe(kind);
			expect(error.message).toContain('Not your team');
		});
	});

	describe('listEvaluations (R2)', () => {
		it('lists the evaluation runs in the order of the backend', async () => {
			const fetch = fakeFetch(() =>
				json({ evaluations: [{ runId: 'e1', createdAt: '2024-01-01' }, { runId: 'e2' }] })
			);

			expect(await service(fetch).listEvaluations(RUN)).toEqual(['e1', 'e2']);
			expect(fetch.urls[0].pathname).toBe('/v1/runs/run%2F1/evaluations');
		});

		it('is empty on 204', async () => {
			expect(await service(fakeFetch(noContent)).listEvaluations(RUN)).toEqual([]);
		});
	});

	describe('inspectRun (R4, R5)', () => {
		it('reads the review and the output the viewer may see', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.endsWith('/review')
					? json(REVIEW)
					: json({ files: ['output/run.txt'], stdout: 'done', runtime: { time: '12s', cpu: 95 } })
			);

			expect(await service(fetch).inspectRun(RUN)).toEqual({
				review: REVIEW,
				files: ['output/run.txt'],
				stdout: 'done',
				stderr: undefined,
				tiraLog: undefined,
				runtime: { time: '12s', cpu: '95' }
			});
			expect(fetch.paths().sort()).toEqual(['/v1/runs/run/1/output', '/v1/runs/run/1/review']);
		});

		it('rejects if one of the requests fails', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname.endsWith('/review') ? json(REVIEW) : problem(403, 'Blinded')
			);

			expect((await rejection(service(fetch).inspectRun(RUN))).kind).toBe('forbidden');
		});
	});

	describe('saveReview (R6, V17)', () => {
		it('patches the review with the CSRF token', async () => {
			const fetch = api(() => json(REVIEW));

			await service(fetch).saveReview(RUN, {
				noErrors: false,
				outputError: true,
				softwareError: false,
				comment: 'Wrong format.'
			});

			const [request] = calls(fetch);
			expect(request.method).toBe('PATCH');
			expect(request.url.href).toBe(`${TEST_BASE_URL}/v1/runs/run%2F1/review`);
			expect(request.credentials).toBe('include');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
			expect(request.headers.get('Content-Type')).toBe('application/merge-patch+json');
			expect(JSON.parse(String(request.body))).toEqual({
				noErrors: false,
				invalidOutput: true,
				hasErrorOutput: true,
				otherErrors: false,
				comment: 'Wrong format.'
			});
		});

		it('refuses a contradictory review before sending it', async () => {
			const fetch = api(() => json(REVIEW));
			const review = { noErrors: true, outputError: true, softwareError: false, comment: '' };

			expect((await rejection(service(fetch).saveReview(RUN, review))).kind).toBe('invalid-data');
			expect(fetch.requests).toEqual([]);
		});

		it('loads a new CSRF token and repeats the request once if it was refused', async () => {
			let refused = false;
			const fetch = api(() => {
				if (refused) return json(REVIEW);
				refused = true;
				return json({ detail: 'CSRF Failed: CSRF token missing.' }, 403);
			});
			const review = { noErrors: true, outputError: false, softwareError: false, comment: '' };

			await service(fetch).saveReview(RUN, review);

			expect(fetch.paths()).toEqual([
				'/v1/auth/csrf',
				'/v1/runs/run/1/review',
				'/v1/auth/csrf',
				'/v1/runs/run/1/review'
			]);
		});

		it('rejects as forbidden for viewers who may not review (403)', async () => {
			const fetch = api(() => problem(403, 'Only organizers of the task review runs'));
			const review = { noErrors: true, outputError: false, softwareError: false, comment: '' };

			const error = await rejection(service(fetch).saveReview(RUN, review));
			expect(error.kind).toBe('forbidden');
			expect(error.problem?.detail).toBe('Only organizers of the task review runs');
		});

		it('rejects as network error if there is no response', async () => {
			const fetch = api((url, request) => {
				if (request.method === 'PATCH') throw new TypeError('Failed to fetch');
				return json({});
			});
			const review = { noErrors: true, outputError: false, softwareError: false, comment: '' };

			expect((await rejection(service(fetch).saveReview(RUN, review))).kind).toBe('network');
		});
	});

	describe('setPublished and setBlinded (R7, V14)', () => {
		it.each([
			['setPublished', { published: true }],
			['setBlinded', { blinded: true }]
		] as const)('%s patches the run', async (method, body) => {
			const fetch = api(noContent);

			await service(fetch)[method](RUN, true);

			const [request] = calls(fetch);
			expect(request.method).toBe('PATCH');
			expect(request.url.pathname).toBe('/v1/runs/run%2F1');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
			expect(JSON.parse(String(request.body))).toEqual(body);
		});

		it('sends false to unpublish', async () => {
			const fetch = api(noContent);

			await service(fetch).setPublished(RUN, false);

			expect(JSON.parse(String(calls(fetch)[0].body))).toEqual({ published: false });
		});

		it('rejects a refusal because of the state (409) as forbidden with the detail', async () => {
			const fetch = api(() => problem(409, 'A blinded run cannot be published by its team'));

			const error = await rejection(service(fetch).setPublished(RUN, true));
			expect(error).toMatchObject({ kind: 'forbidden', status: 409 });
			expect(error.message).toContain('blinded run');
		});
	});

	describe('evaluateRun (R3)', () => {
		it('posts to the evaluations of the run (202)', async () => {
			const fetch = api(() => json({ jobId: 'j1' }, 202));

			await service(fetch).evaluateRun(RUN);

			const [request] = calls(fetch);
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe('/v1/runs/run%2F1/evaluations');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
		});

		it('rejects too many evaluations (409) as forbidden', async () => {
			const fetch = api(() => problem(409, 'The run has six evaluations already'));

			expect((await rejection(service(fetch).evaluateRun(RUN))).message).toContain(
				'six evaluations'
			);
		});
	});

	describe('deleteRun (R8, V15)', () => {
		it('deletes the run', async () => {
			const fetch = api(noContent);

			await service(fetch).deleteRun(RUN);

			const [request] = calls(fetch);
			expect(request.method).toBe('DELETE');
			expect(request.url.pathname).toBe('/v1/runs/run%2F1');
			expect(request.headers.get('X-CSRFToken')).toBe('csrf-1');
			expect(request.body).toBeUndefined();
			expect(request.headers.has('Content-Type')).toBe(false);
		});

		it('rejects a published run (409) as forbidden', async () => {
			const fetch = api(() => problem(409, 'Published runs cannot be deleted'));

			expect((await rejection(service(fetch).deleteRun(RUN))).kind).toBe('forbidden');
		});

		it('rejects 404 as not found', async () => {
			expect((await rejection(service(api(() => problem(404, 'x'))).deleteRun(RUN))).kind).toBe(
				'not-found'
			);
		});
	});

	describe('getRunDetails (R9)', () => {
		it('reads the description, commands and BibTeX', async () => {
			const fetch = fakeFetch(() =>
				json({
					description: 'BM25 baseline',
					commands: [{ id: 'tira-run', command: 'tira-run --approach t/team-a/BM25' }, {}],
					bibtex: '@inproceedings{x}'
				})
			);

			expect(await service(fetch).getRunDetails('t', RUN)).toEqual({
				description: 'BM25 baseline',
				commands: [{ id: 'tira-run', command: 'tira-run --approach t/team-a/BM25' }],
				bibtex: '@inproceedings{x}'
			});
			expect(fetch.urls[0].pathname).toBe('/v1/runs/run%2F1/reproduction');
		});

		it.each([401, 403, 404])('is undefined if the viewer may not see it (%i)', async (status) => {
			expect(
				await service(fakeFetch(() => problem(status, 'x'))).getRunDetails('t', RUN)
			).toBeUndefined();
		});

		it('rejects a server error', async () => {
			expect(
				(await rejection(service(fakeFetch(() => problem(500, 'x'))).getRunDetails('t', RUN))).kind
			).toBe('server');
		});
	});

	describe('getRunMetadata (R10)', () => {
		it('reads the document and encodes its name', async () => {
			const fetch = fakeFetch(() =>
				json({ fields: { method: { name: 'BM25' } }, raw: 'method: …' })
			);

			expect(await service(fetch).getRunMetadata('t', RUN, 'ir metadata.yml')).toEqual({
				fields: { method: { name: 'BM25' } },
				raw: 'method: …'
			});
			expect(fetch.urls[0].pathname).toBe('/v1/runs/run%2F1/metadata/ir%20metadata.yml');
		});

		it('is undefined for a document the run does not have (404)', async () => {
			expect(
				await service(fakeFetch(() => problem(404, 'x'))).getRunMetadata('t', RUN, 'x')
			).toBeUndefined();
		});

		it('rejects a response without fields', async () => {
			expect(
				(await rejection(service(fakeFetch(() => json({ raw: '' }))).getRunMetadata('t', RUN, 'x')))
					.kind
			).toBe('invalid-response');
		});
	});

	describe('getComparisonUrl (R11)', () => {
		it('links the comparison page without a request', () => {
			const fetch = fakeFetch(() => json({}));
			const tira = service(fetch);

			expect(tira.getComparisonUrl('task 1', ['a/1', 'b'])).toBe(
				`${TEST_BASE_URL}/v1/tasks/task%201/comparisons/a%2F1/b?depth=10`
			);
			expect(tira.getComparisonUrl('t', ['a', 'b'], 5)).toBe(
				`${TEST_BASE_URL}/v1/tasks/t/comparisons/a/b?depth=5`
			);
			expect(fetch.requests).toEqual([]);
		});
	});

	describe('listUnreviewedRuns (R12)', () => {
		it("filters the task's evaluations by dataset and review state, of every team", async () => {
			const fetch = fakeFetch(() =>
				json({
					measures: [],
					runs: [
						{
							runId: 'run-1',
							datasetId: 'dataset-1',
							team: { id: 'team-a' },
							submission: 'upload',
							review: 'unreviewed',
							published: false,
							blinded: false,
							ownedByViewer: false,
							metadataNames: []
						}
					]
				})
			);

			const runs = await service(fetch).listUnreviewedRuns('task 1', 'dataset 1');

			expect(fetch.urls[0].pathname).toBe('/v1/tasks/task%201/evaluations');
			expect(Object.fromEntries(fetch.urls[0].searchParams)).toEqual({
				'filter[datasetId]': 'dataset 1',
				'filter[reviewState]': 'unreviewed'
			});
			expect(runs).toEqual([
				expect.objectContaining({ runId: 'run-1', team: { id: 'team-a', name: 'team-a' } })
			]);
		});

		it('lists nothing for 204', async () => {
			expect(await service(fakeFetch(noContent)).listUnreviewedRuns('t', 'd')).toEqual([]);
		});
	});
});
