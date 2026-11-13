import { describe, expect, it } from 'vitest';
import type { System } from '#lib/data/index.ts';
import { groupByTeam } from './teams.ts';

const system = (team: string, name: string, taskIds: string[]): System => ({
	team,
	name,
	kind: 'docker',
	taskIds
});

describe('groupByTeam', () => {
	it('groups systems by team and collects their tasks once', () => {
		const a1 = system('a', '1', ['t1', 't2']);
		const b1 = system('b', '1', ['t3']);
		const a2 = system('a', '2', ['t2', 't4']);

		expect(groupByTeam([a1, b1, a2])).toEqual([
			{ name: 'a', systems: [a1, a2], taskIds: ['t1', 't2', 't4'] },
			{ name: 'b', systems: [b1], taskIds: ['t3'] }
		]);
	});
});
