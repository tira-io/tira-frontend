import { describe, expect, it } from 'vitest';
import { teamFromUrl, teamHref } from './team-url.ts';

const url = (search: string) => new URL(`https://tira.example/tasks/t/submissions${search}`);

describe('teamFromUrl', () => {
	it('takes the team of an old link if it is one of the user', () => {
		expect(teamFromUrl(url('?team=b'), ['a', 'b'])).toBe('b');
	});

	it('falls back to the first team for a missing or foreign team', () => {
		expect(teamFromUrl(url(''), ['a', 'b'])).toBe('a');
		expect(teamFromUrl(url('?team=other'), ['a', 'b'])).toBe('a');
	});
});

describe('teamHref', () => {
	it('puts the team into the path', () => {
		expect(teamHref('/tasks/[id]/submissions/[team]/code', 't', 'a')).toBe(
			'/tasks/t/submissions/a/code'
		);
	});

	it('adds further parameters and leaves out undefined ones', () => {
		expect(
			teamHref('/tasks/[id]/submissions/[team]', 't', 'b', { software: 's 1', x: undefined })
		).toBe('/tasks/t/submissions/b?software=s+1');
	});
});
