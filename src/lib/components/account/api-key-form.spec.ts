import { describe, expect, it } from 'vitest';
import {
	DEFAULT_EXPIRY_DAYS,
	describeGroup,
	emptyDraft,
	parseEntries,
	toNewApiKey,
	validateDraft
} from './api-key-form.ts';

const valid = { ...emptyDraft(), name: 'CI', scopes: ['tasks:read' as const] };

describe('validateDraft', () => {
	it('accepts a name and a scope; nothing else is required', () => {
		expect(validateDraft(valid)).toEqual({});
	});

	it('starts without scopes, groups and limits, and expires in 90 days', () => {
		expect(emptyDraft()).toMatchObject({
			scopes: [],
			groups: [],
			limitToEntries: false,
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

	it('needs entries if the key is limited, and only the right kind', () => {
		const limited = { ...valid, limitToEntries: true };
		expect(validateDraft({ ...limited, entries: ' \n ' })).toHaveProperty('limitedTo');
		expect(validateDraft({ ...limited, entries: 'tasks/a users/1 tasks' }).limitedTo).toContain(
			'users/1, tasks'
		);
		expect(validateDraft({ ...limited, entries: 'tasks/a/b' })).toHaveProperty('limitedTo');
		expect(validateDraft({ ...limited, entries: 'tasks/a, datasets/b\norganizations/c' })).toEqual(
			{}
		);
	});

	it('ignores entries that are not used', () => {
		expect(validateDraft({ ...valid, entries: 'nonsense' })).toEqual({});
	});
});

describe('parseEntries', () => {
	it('splits at commas and white space, and drops blanks and duplicates', () => {
		expect(parseEntries('tasks/a, tasks/b\n\ntasks/a  datasets/c,')).toEqual([
			'tasks/a',
			'tasks/b',
			'datasets/c'
		]);
	});
});

describe('toNewApiKey', () => {
	const now = new Date('2026-01-01T00:00:00Z');

	it('sends a trimmed name, the chosen groups and the expiry in days', () => {
		expect(toNewApiKey({ ...valid, name: ' CI ', groups: ['tira_org_a'], days: 30 }, now)).toEqual({
			name: 'CI',
			scopes: ['tasks:read'],
			groups: ['tira_org_a'],
			limitedTo: undefined,
			expiresAt: '2026-01-31T00:00:00.000Z'
		});
	});

	it('sends no group if none is chosen, which means none', () => {
		expect(toNewApiKey(valid, now).groups).toEqual([]);
	});

	it('sends the limits only if the key is limited', () => {
		const draft = { ...valid, entries: 'tasks/a tasks/b' };
		expect(toNewApiKey(draft, now).limitedTo).toBeUndefined();
		expect(toNewApiKey({ ...draft, limitToEntries: true }, now).limitedTo).toEqual([
			'tasks/a',
			'tasks/b'
		]);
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
});
