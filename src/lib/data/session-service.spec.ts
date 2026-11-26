import { describe, expect, it } from 'vitest';
import { safeReturnPath } from './session-service.ts';

describe('safeReturnPath', () => {
	it('keeps paths of this site, with query', () => {
		expect(safeReturnPath('/tasks/x?tab=y')).toBe('/tasks/x?tab=y');
	});

	it.each([
		null,
		undefined,
		'',
		'https://evil.example/',
		'//evil.example/',
		'/\\evil.example',
		'tasks'
	])('falls back for %j', (value) => {
		expect(safeReturnPath(value, '/home')).toBe('/home');
	});
});
