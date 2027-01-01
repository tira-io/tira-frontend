import { describe, expect, it } from 'vitest';
import { API_KEY_SCOPES, LIMITED_TO_PATTERN, SESSION_SCOPE } from './api-key-service.ts';

describe('API_KEY_SCOPES', () => {
	// The scopes of https://docs.tira.io/development/specification/restapi/index.html, "API Keys".
	it('are the documented ones, and never the scope of a login', () => {
		expect(API_KEY_SCOPES.map(({ id }) => id)).toEqual([
			'datasets:read',
			'datasets:write',
			'jobs:write',
			'organizations:read',
			'organizations:write',
			'reviews:read',
			'reviews:write',
			'runs:read',
			'runs:write',
			'software:read',
			'software:run',
			'software:write',
			'tasks:read',
			'tasks:write',
			'users:read'
		]);
		expect(API_KEY_SCOPES.map(({ id }) => id)).not.toContain(SESSION_SCOPE);
	});

	it('all have a label that tells them apart', () => {
		expect(new Set(API_KEY_SCOPES.map(({ label }) => label)).size).toBe(API_KEY_SCOPES.length);
	});
});

describe('LIMITED_TO_PATTERN', () => {
	it.each(['tasks/touche', 'organizations/webis', 'datasets/a-b.c'])('accepts %s', (entry) => {
		expect(LIMITED_TO_PATTERN.test(entry)).toBe(true);
	});

	it.each(['tasks', 'tasks/', 'tasks/a/b', 'users/1', ' tasks/a'])('refuses %j', (entry) => {
		expect(LIMITED_TO_PATTERN.test(entry)).toBe(false);
	});
});
