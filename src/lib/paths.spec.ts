import type { ResolvedPathname } from '$app/types';
import { describe, expect, it } from 'vitest';
import { systemPath, teamPath, withQuery } from './paths.ts';

describe('withQuery', () => {
	const path = '/tasks/a/compare' as ResolvedPathname;

	it('appends an encoded query', () => {
		expect(withQuery(path, { systems: 'a:1,b 2' })).toBe('/tasks/a/compare?systems=a%3A1%2Cb+2');
	});

	it('leaves the path alone without parameters', () => {
		expect(withQuery(path, {})).toBe(path);
	});

	it('puts the anchor after the query', () => {
		expect(withQuery(path, { a: 'b' }, 'all')).toBe('/tasks/a/compare?a=b#all');
		expect(withQuery(path, {}, 'all')).toBe('/tasks/a/compare#all');
	});
});

describe('teamPath and systemPath', () => {
	it('encode team and system names', () => {
		expect(teamPath('a b')).toBe('/teams/a%20b');
		expect(systemPath({ team: 'pan23', name: 'IR Lab23/24: epoch # 24' })).toBe(
			'/teams/pan23/IR%20Lab23%2F24%3A%20epoch%20%23%2024'
		);
	});
});
