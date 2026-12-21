/** A `RunService` for component tests: every method is a mock with a sensible default. */
import { vi } from 'vitest';
import type {
	LeaderboardEntry,
	RunDetails,
	RunInspection,
	RunMetadata,
	TeamRun,
	TeamRuns
} from '#lib/data/model.ts';
import type { RunService } from '#lib/data/run-service.ts';

export function teamRun(overrides: Partial<TeamRun> = {}): TeamRun {
	const runId = overrides.runId ?? '2024-01-01-10-00-00';
	return {
		id: runId,
		runId,
		datasetId: 'test-2024',
		team: { id: 'team-a', name: 'team-a' },
		submission: 'software',
		review: 'unreviewed',
		published: false,
		blinded: false,
		ownedByViewer: true,
		scores: { ndcg: 0.5 },
		links: {},
		metadataNames: [],
		...overrides
	};
}

export const inspection: RunInspection = {
	review: {
		state: 'unreviewed',
		noErrors: false,
		missingOutput: false,
		extraneousOutput: false,
		invalidOutput: false,
		hasErrorOutput: false,
		otherErrors: false,
		comment: '',
		published: false,
		blinded: false
	},
	files: ['output', '└── run.txt'],
	stdout: 'Indexing 100 documents',
	stderr: '',
	tiraLog: 'started',
	runtime: { 'elapsed time': '12s' }
};

export function fakeRunService(
	runs: TeamRuns = {
		measures: [{ key: 'ndcg', label: 'nDCG@10', better: 'higher' }],
		entries: [teamRun()]
	}
) {
	return {
		listTeamRuns: vi.fn(async () => runs),
		listEvaluations: vi.fn(async () => []),
		inspectRun: vi.fn(async () => inspection),
		listUnreviewedRuns: vi.fn(async (): Promise<readonly LeaderboardEntry[]> => []),
		saveReview: vi.fn(async () => {}),
		setPublished: vi.fn(async () => {}),
		setBlinded: vi.fn(async () => {}),
		evaluateRun: vi.fn(async () => {}),
		deleteRun: vi.fn(async () => {}),
		getRunDetails: vi.fn(async (): Promise<RunDetails | undefined> => undefined),
		getRunMetadata: vi.fn(async (): Promise<RunMetadata | undefined> => undefined),
		getComparisonUrl: vi.fn(
			(taskId: string, ids: readonly [string, string]) =>
				`https://tira.example/diffir/${taskId}/10/${ids[0]}/${ids[1]}`
		)
	} satisfies RunService;
}
