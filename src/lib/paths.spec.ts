import type { ResolvedPathname } from '$app/types';
import { describe, expect, it } from 'vitest';
import { withQuery } from './paths.ts';

describe('withQuery', () => {
	const path = '/tasks/a/compare' as ResolvedPathname;

	it('appends an encoded query', () => {
		expect(withQuery(path, { systems: 'a:1,b 2' })).toBe('/tasks/a/compare?systems=a%3A1%2Cb+2');
	});

	it('leaves the path alone without parameters', () => {
		expect(withQuery(path, {})).toBe(path);
	});
});
