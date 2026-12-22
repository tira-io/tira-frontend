/**
 * What a viewer may do with a run, following the rules of the backend (`docs/v1-proposal/runs.md`):
 * the team of a run inspects, evaluates and deletes it; reviewers (organizers of the task, admins)
 * also review it; only TIRA admins publish and blind runs and compare two runs (DiffIR). Published
 * runs and runs reviewed as valid cannot be deleted.
 *
 * Publishing is offered to admins only, as in the old frontend. The legacy backend refuses it from
 * organizers (E24), and although it would accept it from the team, it is not the team's decision.
 *
 * These rules only shape the page; the backend checks every request again.
 */
import type { ReviewState, TeamRun } from '#lib/data/model.ts';

export interface RunViewer {
	/** Organizers of the task and admins review its runs. */
	readonly reviewer: boolean;
	/** TIRA admins. */
	readonly admin: boolean;
}

export interface RunActions {
	readonly publish: boolean;
	readonly evaluate: boolean;
	readonly review: boolean;
	readonly blind: boolean;
	/** Whether the run can be deleted; if not, `deleteBlocked` says why. */
	readonly delete: boolean;
	readonly deleteBlocked?: string;
}

export function runActions(
	run: Pick<TeamRun, 'published' | 'blinded' | 'review'>,
	viewer: RunViewer
): RunActions {
	const deleteBlocked = run.published
		? viewer.admin
			? 'Published runs cannot be deleted. Unpublish the run first.'
			: 'Published runs cannot be deleted. Ask the TIRA admins to unpublish it first.'
		: run.review === 'valid'
			? 'Runs reviewed as valid cannot be deleted. Ask the organizers to delete it.'
			: undefined;
	return {
		publish: viewer.admin,
		evaluate: true,
		review: viewer.reviewer || viewer.admin,
		blind: viewer.admin,
		delete: deleteBlocked === undefined,
		deleteBlocked
	};
}

export const REVIEW_LABELS: Readonly<Record<ReviewState, string>> = {
	valid: 'Valid',
	invalid: 'Invalid',
	unreviewed: 'Not reviewed yet'
};

/** The state of a run in a few words, e.g. "Valid · Published · Output hidden". */
export function runStateText(run: Pick<TeamRun, 'published' | 'blinded' | 'review'>): string {
	return [
		REVIEW_LABELS[run.review],
		run.published ? 'Published' : 'Not published',
		run.blinded && 'Output hidden'
	]
		.filter(Boolean)
		.join(' · ');
}

/**
 * The two runs to compare, in the order they were selected; `undefined` unless exactly two are
 * selected.
 */
export function comparisonPair(selected: Iterable<string | number>): [string, string] | undefined {
	const ids = [...selected].map(String);
	return ids.length === 2 ? [ids[0], ids[1]] : undefined;
}
