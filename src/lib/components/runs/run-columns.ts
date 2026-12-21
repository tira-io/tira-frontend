/**
 * The columns of a team's runs list: dataset, run, state, then one per measure. Kept apart from
 * the component so the formatting can be tested without a browser.
 */
import { formatScore } from '#lib/leaderboard/leaderboard.ts';
import type { DatasetId, Measure, TeamRun } from '#lib/data/model.ts';
import type { Column } from '../table/types.ts';
import { runStateText } from './run-actions.ts';

/** Starts the column ID of every measure, followed by the measure's key. */
export const MEASURE_PREFIX = 'measure:';

/** Names datasets by their ID; unknown IDs are shown as they are. */
export function datasetNamer(
	datasets: readonly { readonly id: DatasetId; readonly name: string }[]
): (id: DatasetId) => string {
	const names = new Map(datasets.map(({ id, name }) => [id, name]));
	return (id) => names.get(id) ?? id;
}

export function teamRunColumns(
	measures: readonly Measure[],
	datasetName: (id: DatasetId) => string
): Column<TeamRun>[] {
	return [
		{ id: 'dataset', label: 'Dataset', value: (run) => datasetName(run.datasetId) },
		{ id: 'run', label: 'Run', value: (run) => run.runId, card: 'line' },
		{
			id: 'state',
			label: 'State',
			type: 'enum',
			value: (run) => runStateText(run),
			values: (run) => runStateText(run).split(' · '),
			card: 'line'
		},
		...measures.map((measure): Column<TeamRun> => ({
			id: MEASURE_PREFIX + measure.key,
			label: measure.label,
			type: 'number',
			align: 'end',
			// A missing score is '' so it sorts after all scores and fails number filters.
			value: (run) => run.scores[measure.key] ?? '',
			text: (run) => formatScore(run.scores[measure.key])
		}))
	];
}
