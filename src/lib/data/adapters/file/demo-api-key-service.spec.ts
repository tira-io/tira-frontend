import { describe, expect, it } from 'vitest';
import { ApiKeyFieldError } from '../../api-key-service.ts';
import { createDemoApiKeyService } from './demo-api-key-service.ts';
import { createDemoSessionService } from './demo-session-service.ts';

const NOW = new Date('2026-03-01T12:00:00Z');
const GROUPS = ['tira_org_touche', 'tira_vm_demo-team'];
const create = () => createDemoApiKeyService(GROUPS, () => NOW);
const inDays = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();

describe('createDemoApiKeyService', () => {
	it('starts with sessions, one of them in use, and keys', async () => {
		const tokens = await create().list();

		expect(tokens.filter(({ kind }) => kind === 'session').map(({ current }) => current)).toEqual([
			true,
			false
		]);
		expect(tokens.filter(({ kind }) => kind === 'key').length).toBeGreaterThan(0);
		expect(tokens.every(({ expiresAt }) => Date.parse(expiresAt) > NOW.getTime())).toBe(true);
	});

	it('creates a key that is listed afterwards, without its secret', async () => {
		const service = create();

		const created = await service.create({
			name: 'New',
			scopes: ['tasks:read'],
			groups: ['tira_org_touche'],
			expiresAt: inDays(30)
		});

		expect(created.key).toMatch(/^tira_demo_/);
		const listed = (await service.list()).find(({ id }) => id === created.id);
		expect(listed).toMatchObject({ name: 'New', groups: ['tira_org_touche'], kind: 'key' });
		expect(JSON.stringify(listed)).not.toContain(created.key);
	});

	it('gives every key its own secret and no groups unless chosen', async () => {
		const service = create();
		const key = { name: 'K', scopes: ['tasks:read'] as const, expiresAt: inDays(30) };

		const [first, second] = [await service.create(key), await service.create(key)];

		expect(first.key).not.toBe(second.key);
		expect(first.groups).toEqual([]);
	});

	it('refuses what the backend refuses, by field', async () => {
		const service = create();
		const key = { name: 'K', scopes: ['tasks:read'] as const, expiresAt: inDays(30) };

		const error = await service
			.create({ ...key, groups: ['admins'], limitedTo: ['x'], expiresAt: inDays(400) })
			.catch((reason) => reason);

		expect(error).toBeInstanceOf(ApiKeyFieldError);
		expect(Object.keys(error.fields).sort()).toEqual(['expiresAt', 'groups', 'limitedTo']);
		await expect(service.create({ ...key, expiresAt: inDays(-1) })).rejects.toBeInstanceOf(
			ApiKeyFieldError
		);
		expect(await service.list()).toHaveLength(4);
	});

	it('revokes keys and sessions, and a second time is fine', async () => {
		const service = create();

		await service.revoke('demo-key-1');
		await service.revoke('demo-key-1');
		await service.revoke('demo-session-2');

		expect((await service.list()).map(({ id }) => id)).toEqual(['demo-session-1', 'demo-key-2']);
	});

	it('does not let the caller change the stored keys', async () => {
		const service = create();
		((await service.list())[0].scopes as string[]).length = 0;

		expect((await service.list())[0].scopes).toEqual(['*']);
	});
});

describe('the groups of the demo viewer', () => {
	it('follow from its teams, organizations and admin role', async () => {
		const viewer = {
			kind: 'user' as const,
			username: 'u',
			admin: true,
			teams: ['demo-team'],
			organizerOf: ['touche']
		};

		const shown = await createDemoSessionService(viewer).getViewer();

		expect(shown).toMatchObject({
			groups: ['admins', 'tira_org_touche', 'tira_vm_demo-team']
		});
	});
});
