import { describe, expect, it } from 'vitest';
import { decodeEnvelope } from '../legacy/envelope.ts';
import { toLeaderboard, toTeamRuns } from './leaderboard.ts';

const BASE_URL = 'https://tira.test';

/** A run of E20/E21 after `__normalize_run`, with both downloads. */
const RUN = {
	vm_id: 'team-a',
	run_id: '2024-01-15-10-20-30',
	dataset_id: 'd-training',
	published: true,
	blinded: false,
	review_state: 'valid',
	link_run_download: '/task/t/user/team-a/dataset/d-training/download/2024-01-15-10-20-30.zip',
	link_results_download: '/task/t/user/team-a/dataset/d-training/download/2024-01-15-11-00-00.zip',
	valid_formats: { ir_metadata: ['b.yml', 'a.yml', 'a.yml', ''], 'run.txt': true },
	review_comment: 'Looks fine.',
	MAP: 0.3
};

const envelope = (runs: unknown[]) =>
	decodeEnvelope({ status: 0, context: { ev_keys: ['MAP'], runs } }, 'GET /api/x');

describe('toLeaderboard (E20)', () => {
	it('links the download of the evaluation results', () => {
		const [entry] = toLeaderboard(envelope([RUN]), 'GET /api/x', {
			datasetId: 'd-training',
			baseUrl: BASE_URL
		}).entries;

		expect(entry.links).toEqual({
			download: `${BASE_URL}/task/t/user/team-a/dataset/d-training/download/2024-01-15-10-20-30.zip`,
			results: `${BASE_URL}/task/t/user/team-a/dataset/d-training/download/2024-01-15-11-00-00.zip`
		});
		expect(entry).not.toHaveProperty('metadataNames');
	});

	it('drops a results link that is not http(s)', () => {
		const [entry] = toLeaderboard(
			envelope([{ ...RUN, link_results_download: 'javascript:alert(1)' }]),
			'GET /api/x',
			{ datasetId: 'd-training', baseUrl: BASE_URL }
		).entries;

		expect(entry.links.results).toBeUndefined();
	});

	it('shows the newest evaluation of a run that was evaluated again', () => {
		const other = { ...RUN, vm_id: 'team-b', MAP: 0.4 };
		const again = {
			...RUN,
			MAP: 0.7,
			link_results_download: RUN.link_results_download.replace('11-00-00', '12-00-00')
		};

		const { entries } = toLeaderboard(envelope([RUN, other, again]), 'GET /api/x', {
			datasetId: 'd-training',
			baseUrl: BASE_URL
		});

		expect(entries.map(({ team, scores }) => [team.id, scores.MAP])).toEqual([
			['team-a', 0.7],
			['team-b', 0.4]
		]);
		expect(entries[0].links.results).toContain('2024-01-15-12-00-00.zip');
	});
});

describe('toTeamRuns (E21)', () => {
	it('reads the review comment, the ir_metadata names and both downloads', () => {
		const [entry] = toTeamRuns(envelope([RUN]), 'GET /api/x', { baseUrl: BASE_URL }).entries;

		expect(entry).toMatchObject({
			datasetId: 'd-training',
			reviewComment: 'Looks fine.',
			metadataNames: ['b.yml', 'a.yml'],
			links: { results: expect.stringContaining('2024-01-15-11-00-00.zip') }
		});
	});

	it.each([undefined, null, {}, { ir_metadata: 'a.yml' }])(
		'has no metadata names for valid_formats %o',
		(validFormats) => {
			const [entry] = toTeamRuns(
				envelope([{ ...RUN, valid_formats: validFormats, review_comment: '' }]),
				'GET /api/x',
				{ baseUrl: BASE_URL }
			).entries;

			expect(entry.metadataNames).toEqual([]);
			expect(entry.reviewComment).toBeUndefined();
		}
	);
});
