/**
 * Reviews the demo user saved for runs of the data file's leaderboards, shared by the demo
 * services: the run service records them, and the admin service counts the runs that still wait
 * for a review from them, so the Reviews section matches the runs listed below it. Kept in memory
 * until the page reloads; the leaderboards themselves keep showing the file's state.
 */
import type { LeaderboardEntry, ReviewState } from '../../model.ts';

const states = new Map<string, ReviewState>();

const keyOf = (datasetId: string, team: string, runId: string) =>
	`${datasetId}\u0000${team}\u0000${runId}`;

export function recordReviewState(
	datasetId: string,
	team: string,
	runId: string,
	state: ReviewState
): void {
	states.set(keyOf(datasetId, team, runId), state);
}

/** The review state of a leaderboard run: the one saved in the demo, else the file's. */
export function reviewStateOf(datasetId: string, entry: LeaderboardEntry): ReviewState {
	return states.get(keyOf(datasetId, entry.team.id, entry.runId)) ?? entry.review;
}

/** For tests: forgets every saved review. */
export function clearReviewStates(): void {
	states.clear();
}
