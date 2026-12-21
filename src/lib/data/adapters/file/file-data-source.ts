/** `DataSource` that answers from a snapshot (see `snapshot.ts`), for working without a backend. */
import type { DataSource } from '../../data-source.ts';
import { eventsFromFiles } from '../shared/events.ts';
import type { Snapshot } from './snapshot.ts';

export function createFileDataSource(snapshot: Snapshot): DataSource {
	const tasks = new Map(snapshot.tasks.map((task) => [task.id, task]));
	const datasets = new Map(snapshot.datasets.map((dataset) => [dataset.id, dataset]));
	const systemDetails = new Map(
		snapshot.systems.map(({ system, details }) => [systemKey(system.team, system.name), details])
	);

	// Return copies of the lists, so callers cannot change the shared snapshot.
	return {
		listTasks: async () => [...snapshot.tasks],
		getTask: async (id) => tasks.get(id),
		listDatasets: async () => [...snapshot.datasets],
		listTaskDatasets: async (taskId) =>
			snapshot.datasets
				.filter((dataset) => dataset.task.id === taskId)
				.map(({ id, name, visibility }) => ({ id, name, visibility })),
		getDataset: async (id) => datasets.get(id),
		getStatistics: async () => snapshot.statistics,
		getLeaderboard: async (_taskId, datasetId) =>
			snapshot.leaderboards.get(datasetId) ?? { datasetId, measures: [], entries: [] },
		listSystems: async () => snapshot.systems.map(({ system }) => system),
		getSystem: async (team, name) => systemDetails.get(systemKey(team, name)),
		// Data files have no TIREx catalog; the page then says that there are no components.
		listIrComponents: async () => [],
		getIrComponentSnippet: async () => undefined,
		...eventsFromFiles
	};
}

const systemKey = (team: string, name: string) => JSON.stringify([team, name]);
