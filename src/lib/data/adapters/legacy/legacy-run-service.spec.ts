import { describe, expect, it } from 'vitest';
import { DataSourceError } from '../../errors.ts';
import type { Fetch } from '../../internal/http.ts';
import { fakeFetch, json, TEST_BASE_URL } from '../../internal/testing.ts';
import type { RunRef } from '../../model.ts';
import { createLegacyRunService } from './legacy-run-service.ts';

const RUN: RunRef = { team: 'team a', datasetId: 'dataset/1', runId: '2024-01-15-10-20-30' };

function service(fetch: Fetch) {
	return createLegacyRunService({ baseUrl: TEST_BASE_URL, fetch });
}

const ok = (context: unknown = {}) => json({ status: 0, context });
const html = (status = 200) =>
	new Response('<!DOCTYPE html><html>Login</html>', {
		status,
		headers: { 'content-type': 'text/html' }
	});
/** Django's `HttpResponseNotAllowed`, TIRA's "forbidden". */
const notAllowed = () => new Response('Access forbidden.', { status: 405 });

async function rejection(promise: Promise<unknown>): Promise<DataSourceError> {
	const error = await promise.then(
		() => undefined,
		(reason: unknown) => reason
	);
	expect(error).toBeInstanceOf(DataSourceError);
	return error as DataSourceError;
}

/** A row of E21 as `get_evaluations_by_vm` sends it, after `__normalize_run`. */
function row(overrides: Record<string, unknown> = {}) {
	return {
		dataset_id: 'msmarco-passage-20230107-training',
		vm_id: 'team-a',
		input_software_name: 'BM25',
		run_id: '2024-01-15-10-20-30',
		published: true,
		blinded: false,
		is_upload: false,
		is_software: true,
		review_state: 'valid',
		link_code: null,
		link_to_team: 'https://www.tira.io/g/tira_vm_team-a',
		owned_by_user: true,
		selectable: true,
		link_results_download:
			'/task/t/user/team-a/dataset/msmarco-passage-20230107-training/download/2024-01-15-11-00-00.zip',
		link_run_download:
			'/task/t/user/team-a/dataset/msmarco-passage-20230107-training/download/2024-01-15-10-20-30.zip',
		link_serp:
			'/serp/t/user/team-a/dataset/msmarco-passage-20230107-training/10/2024-01-15-10-20-30',
		'nDCG@10': 0.431,
		RR: 0.5,
		...overrides
	};
}

function teamRunsContext(runs: unknown[], evKeys = ['nDCG@10', 'RR']) {
	return {
		role: 'participant',
		task_id: 't',
		ev_keys: evKeys,
		table_sort_by: [{ key: 'run_id', order: 'desc' }],
		runs,
		table_headers: [
			{ title: 'Dataset', key: 'dataset_id' },
			{ title: 'Run', key: 'run_id' },
			...evKeys.filter((key) => key !== 'MAP').map((key) => ({ title: key, key })),
			{ title: '', key: 'actions', sortable: false }
		],
		table_headers_small_layout: [
			{ title: 'Dataset', key: 'dataset_id' },
			{ title: 'Run', key: 'run_id' }
		]
	};
}

describe('legacy run service', () => {
	describe('listUnreviewedRuns', () => {
		it("reads the dataset's leaderboard with only the unreviewed runs, like the old overview", async () => {
			const fetch = fakeFetch(() =>
				ok({
					...teamRunsContext([row({ review_state: 'no-review', published: false })]),
					table_sort_by: [{ key: 'nDCG@10', order: 'desc' }]
				})
			);

			const runs = await service(fetch).listUnreviewedRuns('task 1', 'dataset 1');

			expect(fetch.paths()).toEqual([
				'/api/evaluations/task 1/dataset 1?show_only_unreviewed=true'
			]);
			expect(fetch.requests[0].credentials).toBe('include');
			expect(runs).toEqual([
				expect.objectContaining({
					runId: '2024-01-15-10-20-30',
					team: expect.objectContaining({ id: 'team-a' }),
					approach: 'BM25',
					review: 'unreviewed',
					published: false
				})
			]);
		});

		it('reports a refusal of the backend', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'Dataset x does not exist' }));

			expect((await rejection(service(fetch).listUnreviewedRuns('t', 'x'))).kind).toBe('not-found');
		});
	});

	describe('listTeamRuns', () => {
		it('lists the runs of a Docker software with their scores and datasets', async () => {
			const fetch = fakeFetch(() =>
				ok(
					teamRunsContext([
						row(),
						row({
							dataset_id: 'msmarco-passage-20230107-test',
							run_id: '2024-02-01-08-00-00',
							published: 0,
							blinded: 1,
							review_state: 'no-review',
							'nDCG@10': null,
							RR: ''
						})
					])
				)
			);

			const runs = await service(fetch).listTeamRuns('task 1', 'team a', {
				kind: 'software',
				softwareId: '42'
			});

			expect(fetch.paths()).toEqual(['/api/evaluations-of-vm/task 1/team a?docker_software_id=42']);
			expect(fetch.urls[0].pathname).toBe('/api/evaluations-of-vm/task%201/team%20a');
			expect(fetch.requests[0].credentials).toBe('include');
			expect(runs.measures).toEqual([
				{ key: 'nDCG@10', label: 'nDCG@10', better: 'higher' },
				{ key: 'RR', label: 'RR', better: 'higher' }
			]);
			// Newest first, like the old frontend sorts them.
			expect(runs.entries).toEqual([
				{
					id: 'team-a:2024-02-01-08-00-00',
					runId: '2024-02-01-08-00-00',
					datasetId: 'msmarco-passage-20230107-test',
					team: { id: 'team-a', name: 'team-a', url: 'https://forum.tira.io/g/tira_vm_team-a' },
					approach: 'BM25',
					submission: 'software',
					review: 'unreviewed',
					published: false,
					blinded: true,
					ownedByViewer: true,
					scores: {},
					links: {
						download: `${TEST_BASE_URL}/task/t/user/team-a/dataset/msmarco-passage-20230107-training/download/2024-01-15-10-20-30.zip`,
						results: `${TEST_BASE_URL}/task/t/user/team-a/dataset/msmarco-passage-20230107-training/download/2024-01-15-11-00-00.zip`,
						serp: `${TEST_BASE_URL}/serp/t/user/team-a/dataset/msmarco-passage-20230107-training/10/2024-01-15-10-20-30`
					},
					reviewComment: undefined,
					metadataNames: []
				},
				expect.objectContaining({
					id: 'team-a:2024-01-15-10-20-30',
					datasetId: 'msmarco-passage-20230107-training',
					review: 'valid',
					published: true,
					scores: { 'nDCG@10': 0.431, RR: 0.5 }
				})
			]);
		});

		it('asks for an upload group or all uploads and encodes the ID', async () => {
			const fetch = fakeFetch(() => ok(teamRunsContext([])));
			const tira = service(fetch);

			await tira.listTeamRuns('t', 'team-a', { kind: 'upload-group', groupId: '7 & 8' });
			await tira.listTeamRuns('t', 'team-a', { kind: 'all-uploads' });

			expect(fetch.urls[0].searchParams.get('upload_id')).toBe('7 & 8');
			expect(fetch.urls[0].searchParams.has('docker_software_id')).toBe(false);
			expect(fetch.urls[1].search).toBe('?upload_id=all-uploads');
		});

		it('reads uploads of all groups, whose missing scores are "-"', async () => {
			const upload = row({
				input_software_name: 'my upload',
				is_upload: true,
				review_comment: 'looks fine',
				valid_formats: { ir_metadata: ['ir-metadata.yml'] },
				'nDCG@10': '-',
				RR: 0.25
			});
			const fetch = fakeFetch(() => ok(teamRunsContext([upload])));

			const { entries } = await service(fetch).listTeamRuns('t', 'team-a', { kind: 'all-uploads' });

			expect(entries).toMatchObject([
				{
					submission: 'upload',
					approach: 'my upload',
					scores: { RR: 0.25 },
					reviewComment: 'looks fine',
					metadataNames: ['ir-metadata.yml']
				}
			]);
		});

		it('has no review comment if it is empty, and no metadata names without ir_metadata', async () => {
			const upload = row({
				is_upload: true,
				review_comment: '  ',
				valid_formats: { 'run.txt': true }
			});
			const fetch = fakeFetch(() => ok(teamRunsContext([upload])));

			const [entry] = (await service(fetch).listTeamRuns('t', 'team-a', { kind: 'all-uploads' }))
				.entries;

			expect(entry.reviewComment).toBeUndefined();
			expect(entry.metadataNames).toEqual([]);
		});

		it('keeps the newest evaluation of a run evaluated twice', async () => {
			const fetch = fakeFetch(() =>
				ok(teamRunsContext([row({ 'nDCG@10': 0.1 }), row({ 'nDCG@10': 0.2 })]))
			);

			const { entries } = await service(fetch).listTeamRuns('t', 'team-a', {
				kind: 'software',
				softwareId: '1'
			});

			expect(entries.map((entry) => entry.scores['nDCG@10'])).toEqual([0.2]);
		});

		it('leaves out measures the backend shows no column for', async () => {
			const fetch = fakeFetch(() => ok(teamRunsContext([row()], ['nDCG@10', 'RR', 'MAP'])));

			const { measures } = await service(fetch).listTeamRuns('t', 'team-a', {
				kind: 'software',
				softwareId: '1'
			});

			expect(measures.map((measure) => measure.key)).toEqual(['nDCG@10', 'RR']);
		});

		it('skips rows without a dataset', async () => {
			const fetch = fakeFetch(() => ok(teamRunsContext([row({ dataset_id: null }), row()])));

			const { entries } = await service(fetch).listTeamRuns('t', 'team-a', {
				kind: 'software',
				softwareId: '1'
			});

			expect(entries).toHaveLength(1);
		});

		it('rejects with the backend message if it reports a failure in a 200 response', async () => {
			const fetch = fakeFetch(() =>
				json({ status: 1, message: 'Please pass either a docker_software_id or a upload_id.' })
			);

			const error = await rejection(
				service(fetch).listTeamRuns('t', 'team-a', { kind: 'software', softwareId: '' })
			);
			expect(error.kind).toBe('server');
			expect(error.message).toContain('Please pass either');
		});

		it('rejects as forbidden on HTTP 405 and as unauthorized for the login page', async () => {
			const selection = { kind: 'all-uploads' } as const;
			expect(
				(await rejection(service(fakeFetch(notAllowed)).listTeamRuns('t', 'x', selection))).kind
			).toBe('forbidden');
			expect(
				(await rejection(service(fakeFetch(() => html())).listTeamRuns('t', 'x', selection))).kind
			).toBe('unauthorized');
		});
	});

	describe('listEvaluations', () => {
		it('lists the evaluation runs, newest last, without nulls', async () => {
			const fetch = fakeFetch(() =>
				ok({
					role: 'participant',
					evaluations: [
						'2024-03-01-00-00-00',
						null,
						'2024-01-15-10-20-30-evaluated-run-2024-02-01-00-00-00',
						'2024-03-01-00-00-00'
					]
				})
			);

			expect(await service(fetch).listEvaluations(RUN)).toEqual([
				'2024-01-15-10-20-30-evaluated-run-2024-02-01-00-00-00',
				'2024-03-01-00-00-00'
			]);
			expect(fetch.urls[0].pathname).toBe('/api/evaluations_of_run/team%20a/2024-01-15-10-20-30');
		});

		it('is empty without evaluations', async () => {
			expect(await service(fakeFetch(() => ok({}))).listEvaluations(RUN)).toEqual([]);
		});

		it('rejects as not found for an unknown run', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'run_id does not exist' }));

			expect((await rejection(service(fetch).listEvaluations(RUN))).kind).toBe('not-found');
		});
	});

	describe('inspectRun', () => {
		/** `get_review` for an admin: everything visible, the review with camelCase keys. */
		const ADMIN_REVIEW = {
			role: 'admin',
			dataset: { dataset_id: 'dataset/1', is_confidential: true },
			run: { run_id: RUN.runId, software: 'BM25', dataset: 'dataset/1' },
			review: {
				reviewer: 'maik',
				noErrors: true,
				missingOutput: false,
				extraneousOutput: false,
				invalidOutput: false,
				hasErrorOutput: false,
				otherErrors: false,
				comment: 'Fine.',
				hasErrors: false,
				hasWarnings: false,
				hasNoErrors: true,
				published: true,
				blinded: false
			},
			runtime: { time: '12.3', cpu: '95%', pagefaults: '0', swaps: '0', error: '' },
			files: {
				size: '1.2M',
				lines: '1000',
				files: '1',
				dirs: '0',
				file_list: ['output/', '|-- run.txt', '']
			},
			stdout: '[0 more lines]\nRanking done',
			stderr: 'No Stderr recorded',
			tira_log: 'foo'
		};

		it('reads the review, the output and the runtime', async () => {
			const fetch = fakeFetch(() => ok(ADMIN_REVIEW));

			expect(await service(fetch).inspectRun(RUN)).toEqual({
				review: {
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
					reviewedAt: undefined
				},
				files: ['output/', '|-- run.txt'],
				stdout: '[0 more lines]\nRanking done',
				stderr: 'No Stderr recorded',
				// `get_tira_log` is a stub that always answers "foo".
				tiraLog: undefined,
				runtime: { time: '12.3', cpu: '95%', pagefaults: '0', swaps: '0' }
			});
			expect(fetch.urls[0].pathname).toBe('/api/review/dataset%2F1/team%20a/2024-01-15-10-20-30');
		});

		it('turns "hidden" output into undefined (organizers always get it)', async () => {
			const fetch = fakeFetch(() =>
				ok({
					...ADMIN_REVIEW,
					role: 'guest',
					files: { ...ADMIN_REVIEW.files, file_list: [] },
					stdout: 'hidden',
					stderr: 'hidden',
					tira_log: 'hidden'
				})
			);

			const inspection = await service(fetch).inspectRun(RUN);

			expect(inspection.files).toEqual([]);
			expect(inspection.stdout).toBeUndefined();
			expect(inspection.stderr).toBeUndefined();
			expect(inspection.tiraLog).toBeUndefined();
		});

		it('drops the placeholder line of a run without files', async () => {
			const fetch = fakeFetch(() =>
				ok({
					...ADMIN_REVIEW,
					files: {
						...ADMIN_REVIEW.files,
						file_list: ['output/', 'There are no files in the Output']
					}
				})
			);

			expect((await service(fetch).inspectRun(RUN)).files).toEqual(['output/']);
		});

		it.each([
			[{ reviewer: 'tira', noErrors: true, hasNoErrors: true, hasErrors: false }, 'unreviewed'],
			[{ reviewer: null, noErrors: true }, 'unreviewed'],
			[{ reviewer: 'maik', noErrors: false, otherErrors: true, hasErrors: true }, 'invalid'],
			[{ reviewer: 'maik', noErrors: false, hasNoErrors: true, hasErrors: false }, 'invalid']
		])('derives the review state from %o', async (review, state) => {
			const fetch = fakeFetch(() => ok({ ...ADMIN_REVIEW, review }));

			expect((await service(fetch).inspectRun(RUN)).review.state).toBe(state);
		});

		it('also reads the snake_case review of the specification', async () => {
			const fetch = fakeFetch(() =>
				ok({
					review: {
						reviewer: 'maik',
						no_errors: false,
						invalid_output: true,
						has_error_output: true,
						comment: 'Wrong format.',
						published: false,
						blinded: true,
						review_date: '2024-01-16'
					}
				})
			);

			expect((await service(fetch).inspectRun(RUN)).review).toEqual({
				state: 'invalid',
				noErrors: false,
				missingOutput: false,
				extraneousOutput: false,
				invalidOutput: true,
				hasErrorOutput: true,
				otherErrors: false,
				comment: 'Wrong format.',
				published: false,
				blinded: true,
				reviewer: 'maik',
				reviewedAt: '2024-01-16'
			});
		});

		it('rejects a response without review and a server error', async () => {
			expect((await rejection(service(fakeFetch(() => ok({}))).inspectRun(RUN))).kind).toBe(
				'invalid-response'
			);
			const failing = fakeFetch(() => new Response('IndexError', { status: 500 }));
			expect((await rejection(service(failing).inspectRun(RUN))).kind).toBe('server');
		});
	});

	describe('saveReview', () => {
		function respond() {
			return fakeFetch((url) =>
				url.pathname === '/api/role'
					? json({ status: 0, role: 'admin', csrf: 'token-1', context: {} })
					: json({ status: 0, message: `Updated review for run ${RUN.runId}` })
			);
		}

		it('posts the review with the CSRF token', async () => {
			const fetch = respond();

			await service(fetch).saveReview(RUN, {
				noErrors: false,
				outputError: true,
				softwareError: false,
				comment: 'Wrong format.'
			});

			expect(fetch.paths()).toEqual([
				'/api/role',
				'/tira-admin/edit-review/dataset/1/team a/2024-01-15-10-20-30'
			]);
			const request = fetch.requests[1];
			expect(request.method).toBe('POST');
			expect(request.url.pathname).toBe(
				'/tira-admin/edit-review/dataset%2F1/team%20a/2024-01-15-10-20-30'
			);
			expect(request.headers.get('X-CSRFToken')).toBe('token-1');
			expect(request.headers.get('Content-Type')).toBe('application/json');
			expect(JSON.parse(String(request.body))).toEqual({
				no_errors: false,
				output_error: true,
				software_error: false,
				comment: 'Wrong format.'
			});
		});

		it('refuses a contradictory review before sending it (the backend would save it)', async () => {
			const fetch = respond();

			const error = await rejection(
				service(fetch).saveReview(RUN, {
					noErrors: true,
					outputError: false,
					softwareError: true,
					comment: ''
				})
			);

			expect(error.kind).toBe('invalid-data');
			expect(fetch.requests).toEqual([]);
		});

		it('rejects as forbidden on HTTP 405 (not an organizer of the dataset)', async () => {
			const fetch = fakeFetch((url) =>
				url.pathname === '/api/role'
					? json({ status: 0, role: 'participant', csrf: 'c', context: {} })
					: notAllowed()
			);
			const review = { noErrors: true, outputError: false, softwareError: false, comment: '' };

			expect((await rejection(service(fetch).saveReview(RUN, review))).kind).toBe('forbidden');
		});
	});

	describe('setPublished and setBlinded', () => {
		/** Answers E22 with the evaluations of the run, and E24/E25 with `answer`. */
		function backend(evaluations: string[], answer: (url: URL) => Response) {
			return fakeFetch((url) =>
				url.pathname.startsWith('/api/evaluations_of_run/') ? ok({ evaluations }) : answer(url)
			);
		}
		const changes = (fetch: { urls: URL[] }) =>
			fetch.urls.map((url) => url.pathname).filter((path) => !path.startsWith('/api/'));

		it.each([true, false])(
			'publishes (%s) the run and its evaluations, which the leaderboard shows',
			async (value) => {
				const fetch = backend(['2024-01-15-12-00-00', '2024-01-15-11-00-00'], () =>
					json({ status: '0', published: value, message: `Published is now: ${value}` })
				);

				await service(fetch).setPublished(RUN, value);

				expect(fetch.requests.every((r) => r.method === 'GET')).toBe(true);
				expect(changes(fetch)).toEqual([
					`/publish/team%20a/dataset%2F1/2024-01-15-10-20-30/${value}`,
					`/publish/team%20a/dataset%2F1/2024-01-15-11-00-00/${value}`,
					`/publish/team%20a/dataset%2F1/2024-01-15-12-00-00/${value}`
				]);
			}
		);

		it.each([true, false])(
			'blinds (%s) the run and its evaluations with an explicit "true" or "false"',
			async (value) => {
				const fetch = backend(['2024-01-15-11-00-00'], () =>
					json({ status: '0', blinded: value, message: `Blinded is now: ${value}` })
				);

				await service(fetch).setBlinded(RUN, value);

				expect(changes(fetch)).toEqual([
					`/blind/team%20a/dataset%2F1/2024-01-15-10-20-30/${value}`,
					`/blind/team%20a/dataset%2F1/2024-01-15-11-00-00/${value}`
				]);
			}
		);

		it('changes a run without evaluations alone', async () => {
			const fetch = backend([], () => json({ status: '0', published: true, message: '' }));

			await service(fetch).setPublished(RUN, true);

			expect(changes(fetch)).toEqual(['/publish/team%20a/dataset%2F1/2024-01-15-10-20-30/true']);
		});

		it('changes nothing if the evaluations cannot be listed', async () => {
			const fetch = fakeFetch(notAllowed);

			expect((await rejection(service(fetch).setPublished(RUN, true))).kind).toBe('forbidden');
			expect(changes(fetch)).toEqual([]);
		});

		it('says so if an evaluation was not changed', async () => {
			const fetch = backend(['2024-01-15-11-00-00'], (url) =>
				url.pathname.includes('11-00-00')
					? json({ status: '1', published: false, message: 'Published is now: true' })
					: json({ status: '0', published: true, message: '' })
			);

			const error = await rejection(service(fetch).setPublished(RUN, true));

			expect(error.kind).toBe('server');
			expect(error.message).toContain('its evaluation 2024-01-15-11-00-00 was not');
		});

		it('rejects if the backend reports status "1"', async () => {
			const fetch = backend([], () =>
				json({ status: '1', published: false, message: 'Published is now: true' })
			);

			expect((await rejection(service(fetch).setPublished(RUN, true))).kind).toBe('server');
		});

		it('rejects if the flag did not change', async () => {
			const fetch = backend([], () => json({ status: '0', blinded: false, message: '' }));

			expect((await rejection(service(fetch).setBlinded(RUN, true))).message).toContain(
				'blinded is still false'
			);
		});

		it('rejects as forbidden for organizers, who get HTTP 405', async () => {
			const fetch = backend([], notAllowed);

			expect((await rejection(service(fetch).setBlinded(RUN, true))).kind).toBe('forbidden');
			expect((await rejection(service(fetch).setPublished(RUN, true))).kind).toBe('forbidden');
		});

		it('sends each request once, without retry', async () => {
			const fetch = backend([], () => new Response('', { status: 502 }));

			await rejection(service(fetch).setPublished(RUN, true));

			expect(changes(fetch)).toHaveLength(1);
		});
	});

	describe('evaluateRun', () => {
		it('starts the evaluation', async () => {
			const fetch = fakeFetch(() =>
				json({ status: 0, message: 'ok', new_run: RUN.runId, started_evaluation: true })
			);

			await service(fetch).evaluateRun(RUN);

			expect(fetch.urls[0].pathname).toBe(
				'/grpc/team%20a/run_eval/dataset%2F1/2024-01-15-10-20-30'
			);
			expect(fetch.requests[0].method).toBe('GET');
		});

		it('explains HTTP 412: more than five evaluations exist', async () => {
			const fetch = fakeFetch(() =>
				json({ status: '1', message: 'An evaluation is already in progress.' }, 412)
			);

			const error = await rejection(service(fetch).evaluateRun(RUN));

			expect(error).toMatchObject({ kind: 'forbidden', status: 412 });
			expect(error.message).toContain('more than five');
		});

		it('rejects as not found for an unknown run', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'run_id does not exist' }));

			expect((await rejection(service(fetch).evaluateRun(RUN))).kind).toBe('not-found');
		});
	});

	describe('deleteRun', () => {
		it('deletes the run (HTTP 202)', async () => {
			const fetch = fakeFetch(() => json({ status: 0 }, 202));

			await service(fetch).deleteRun(RUN);

			expect(fetch.urls[0].pathname).toBe(
				'/grpc/team%20a/run_delete/dataset%2F1/2024-01-15-10-20-30'
			);
		});

		it('explains a refusal, which is HTTP 202 with status 1 and a misleading message', async () => {
			const fetch = fakeFetch(() =>
				json(
					{
						status: 1,
						message: `Can not delete run ${RUN.runId} since it is used as an input run.`
					},
					202
				)
			);

			const error = await rejection(service(fetch).deleteRun(RUN));

			expect(error).toMatchObject({ kind: 'forbidden', status: 202 });
			expect(error.message).toContain('Published runs and runs reviewed as valid');
		});
	});

	describe('getRunDetails', () => {
		it('reads the commands of Docker software with a public image', async () => {
			const fetch = fakeFetch(() =>
				ok({
					description: 'No description is available.',
					previous_stage: null,
					cli_command:
						"tira-run \\\n  --input-directory tira-dataset \\\n  --output-directory tira-output \\\n  --approach 't/team-a/BM25'",
					docker_command: 'docker run --rm -ti …',
					python_command: 'tira.run("t/team-a/BM25", "tira-dataset")',
					references_bibtex: '@Comment {No bib entry specified for the run.}',
					references_markdown: '<p>…</p>',
					'tira-run-export': null,
					'tira-run-cli': null,
					'tira-run-python': null,
					docker: null,
					tira_run_export: 'tira-run --export-dataset t/d --output-directory tira-dataset',
					image: 'docker.io/team-a/bm25:1',
					command: 'run.sh'
				})
			);

			expect(await service(fetch).getRunDetails('task 1', RUN)).toEqual({
				description: undefined,
				commands: [
					{
						id: 'tira-run-export',
						command: 'tira-run --export-dataset t/d --output-directory tira-dataset'
					},
					{
						id: 'tira-run',
						command:
							"tira-run \\\n  --input-directory tira-dataset \\\n  --output-directory tira-output \\\n  --approach 't/team-a/BM25'"
					},
					{ id: 'python', command: 'tira.run("t/team-a/BM25", "tira-dataset")' },
					{ id: 'docker', command: 'docker run --rm -ti …' }
				],
				bibtex: '@Comment {No bib entry specified for the run.}'
			});
			expect(fetch.urls[0].pathname).toBe(
				'/task/task%201/vm/team%20a/run_details/2024-01-15-10-20-30'
			);
		});

		it('has no commands for software without a public image', async () => {
			const fetch = fakeFetch(() =>
				ok({
					description: 'Our system.',
					cli_command: null,
					docker_command: null,
					python_command: null,
					'tira-run-cli': null,
					references_bibtex: '@inproceedings{x}'
				})
			);

			expect(await service(fetch).getRunDetails('t', RUN)).toEqual({
				description: 'Our system.',
				commands: [],
				bibtex: '@inproceedings{x}'
			});
		});

		it.each([
			['HTTP 405', notAllowed],
			['the login page', () => html()]
		])('is undefined if the viewer may not see the run (%s)', async (_, respond) => {
			expect(await service(fakeFetch(respond)).getRunDetails('t', RUN)).toBeUndefined();
		});

		it('rejects on a server error', async () => {
			const fetch = fakeFetch(() => new Response('', { status: 500 }));

			expect((await rejection(service(fetch).getRunDetails('t', RUN))).kind).toBe('server');
		});
	});

	describe('getRunMetadata', () => {
		it('reads the parsed and the raw ir_metadata', async () => {
			const metadata = { method: { name: 'BM25' }, resources: { cpu: { process: [] } } };
			const fetch = fakeFetch(() =>
				json({ metadata, raw_metadata: 'method:\n  name: BM25\n', status: '0' })
			);

			expect(await service(fetch).getRunMetadata('task 1', RUN, 'ir metadata.yml')).toEqual({
				fields: metadata,
				raw: 'method:\n  name: BM25\n'
			});
			expect(fetch.urls[0].pathname).toBe(
				'/task/task%201/user/team%20a/dataset/dataset%2F1/view/2024-01-15-10-20-30/metadata/ir%20metadata.yml'
			);
		});

		it('is undefined for a document the run does not have (HTTP 500 with a JSON string as HTML)', async () => {
			const fetch = fakeFetch(
				() =>
					new Response(
						JSON.stringify({ status: 1, message: 'Metadata with name x.yml does not exist.' }),
						{ status: 500, headers: { 'content-type': 'text/html; charset=utf-8' } }
					)
			);

			expect(await service(fetch).getRunMetadata('t', RUN, 'x.yml')).toBeUndefined();
		});

		it('rejects other server errors with their message', async () => {
			const fetch = fakeFetch(
				() =>
					new Response(JSON.stringify({ status: 1, message: 'Could not load metadata: boom' }), {
						status: 500,
						headers: { 'content-type': 'text/html' }
					})
			);

			const error = await rejection(service(fetch).getRunMetadata('t', RUN, 'x.yml'));
			expect(error.kind).toBe('server');
			expect(error.message).toContain('Could not load metadata');
		});

		it('rejects as not found for an unknown run', async () => {
			const fetch = fakeFetch(() => json({ status: 1, message: 'run_id does not exist' }));

			expect((await rejection(service(fetch).getRunMetadata('t', RUN, 'x.yml'))).kind).toBe(
				'not-found'
			);
		});
	});

	describe('getComparisonUrl', () => {
		it('links DiffIR on the API without a request', () => {
			const fetch = fakeFetch(() => json({}));
			const tira = service(fetch);

			expect(tira.getComparisonUrl('task 1', ['run/1', 'run-2'])).toBe(
				`${TEST_BASE_URL}/diffir/task%201/10/run%2F1/run-2`
			);
			expect(tira.getComparisonUrl('t', ['a', 'b'], 25)).toBe(`${TEST_BASE_URL}/diffir/t/25/a/b`);
			expect(tira.getComparisonUrl('t', ['a', 'b'], 0)).toBe(`${TEST_BASE_URL}/diffir/t/10/a/b`);
			expect(fetch.requests).toEqual([]);
		});

		it('is a path on the frontend origin without a base URL', () => {
			const tira = createLegacyRunService({ baseUrl: '', fetch: fakeFetch(() => json({})) });

			expect(tira.getComparisonUrl('t', ['a', 'b'])).toBe('/diffir/t/10/a/b');
		});
	});
});
