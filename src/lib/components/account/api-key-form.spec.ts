import { describe, expect, it } from 'vitest';
import {
	DEFAULT_EXPIRY_DAYS,
	describeGroup,
	emptyDraft,
	isKeyGroup,
	toNewApiKey,
	validateDraft
} from './api-key-form.ts';

const valid = { ...emptyDraft(), name: 'CI', scopes: ['tasks:read' as const] };

describe('validateDraft', () => {
	it('accepts a name and a scope; nothing else is required', () => {
		expect(validateDraft(valid)).toEqual({});
	});

	it('starts without scopes and groups, and expires in 90 days', () => {
		expect(emptyDraft()).toMatchObject({
			scopes: [],
			groups: [],
			days: DEFAULT_EXPIRY_DAYS
		});
		expect(DEFAULT_EXPIRY_DAYS).toBe(90);
	});

	it.each([
		['', 'name'],
		['   ', 'name'],
		['x'.repeat(101), 'name']
	])('refuses the name %j', (name, field) => {
		expect(validateDraft({ ...valid, name })).toHaveProperty(field);
	});

	it('needs a scope', () => {
		expect(validateDraft({ ...valid, scopes: [] })).toHaveProperty('scopes');
	});
});

describe('toNewApiKey', () => {
	const now = new Date('2026-01-01T00:00:00Z');

	it('sends a trimmed name, the chosen groups and the expiry in days', () => {
		expect(toNewApiKey({ ...valid, name: ' CI ', groups: ['tira_org_a'], days: 30 }, now)).toEqual({
			name: 'CI',
			scopes: ['tasks:read'],
			groups: ['tira_org_a'],
			expiresAt: '2026-01-31T00:00:00.000Z'
		});
	});

	it('sends no group if none is chosen, which means none', () => {
		expect(toNewApiKey(valid, now).groups).toEqual([]);
	});

	it('never expires later than the backend allows', () => {
		const days = Math.max(...[30, 90, 180, 365]);
		const expires = new Date(toNewApiKey({ ...valid, days }, now).expiresAt).getTime();
		expect((expires - now.getTime()) / 86_400_000).toBeLessThanOrEqual(366);
	});
});

describe('describeGroup', () => {
	it.each([
		['tira_org_webis', 'Organization webis'],
		['tira_vm_team-a', 'Team team-a'],
		['admins', 'Administrator (admins)'],
		['tira_reviewer', 'Administrator (tira_reviewer)'],
		['tira_org_', 'tira_org_'],
		['other', 'other']
	])('calls %s "%s"', (group, label) => {
		expect(describeGroup(group)).toBe(label);
	});

	it.each([
		['tira_org_webis', true],
		['tira_vm_team-a', true],
		['tira_reviewer', true],
		['admins', false],
		['other', false]
	])('says whether a key may get %s', (group, allowed) => {
		expect(isKeyGroup(group)).toBe(allowed);
	});
});
