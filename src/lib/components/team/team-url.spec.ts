import { describe, expect, it } from 'vitest';
import { teamFromUrl, teamHref } from './team-url.ts';

const url = (search: string) => new URL(`https://tira.example/tasks/t/submissions${search}`);

describe('teamFromUrl', () => {
	it('takes the requested team if it is one of the user', () => {
		expect(teamFromUrl(url('?team=b'), ['a', 'b'])).toBe('b');
	});

	it('falls back to the first team for a missing or foreign team', () => {
		expect(teamFromUrl(url(''), ['a', 'b'])).toBe('a');
		expect(teamFromUrl(url('?team=other'), ['a', 'b'])).toBe('a');
	});
});

describe('teamHref', () => {
	it('leaves the team out for users with one team', () => {
		expect(teamHref('/tasks/t/submissions', 'a', ['a'])).toBe('/tasks/t/submissions');
	});

	it('names the team for users with several, and adds further parameters', () => {
		expect(
			teamHref('/tasks/t/submissions', 'b', ['a', 'b'], { software: 's 1', x: undefined })
		).toBe('/tasks/t/submissions?team=b&software=s+1');
	});
});
