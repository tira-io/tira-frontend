import type { System, TaskId, TeamId } from '#lib/data/index.ts';

/** A team as the team list shows it: derived from the public systems, which name their team. */
export interface Team {
	readonly name: TeamId;
	readonly systems: readonly System[];
	/** The tasks of all its systems, each once, in the order they first appear. */
	readonly taskIds: readonly TaskId[];
}

export function groupByTeam(systems: readonly System[]): Team[] {
	const byTeam = new Map<TeamId, System[]>();
	for (const system of systems) {
		const list = byTeam.get(system.team);
		if (list) list.push(system);
		else byTeam.set(system.team, [system]);
	}
	return [...byTeam].map(([name, teamSystems]) => ({
		name,
		systems: teamSystems,
		taskIds: [...new Set(teamSystems.flatMap((system) => system.taskIds))]
	}));
}
