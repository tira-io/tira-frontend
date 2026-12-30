import { describe, expect, it, vi } from 'vitest';
import { API_KEY_SCOPES, type ApiKeyService } from '#lib/data/api-key-service.ts';
import { DataSourceError } from '#lib/data/errors.ts';
import { CliTokenState, createCliTokenLoader } from './cli-token.svelte.ts';

describe('createCliTokenLoader', () => {
	it('creates a key for the team only, named after the team and the time', async () => {
		const create = vi.fn(async () => ({ key: 'tira_secret' }));
		const load = createCliTokenLoader(
			{ userId: 'jdoe', teamId: 'team-a' },
			async () => ({ create }) as unknown as ApiKeyService,
			() => Date.parse('2026-12-30T17:45:59Z')
		);

		expect(await load()).toBe('tira_secret');
		expect(create).toHaveBeenCalledWith({
			name: 'team-a 2026-12-30 17:45 UTC',
			scopes: API_KEY_SCOPES.map(({ id }) => id),
			groups: ['tira_vm_team-a'],
			expiresAt: '2027-12-30T17:45:59.000Z'
		});
	});

	it('is signed out without a key service', async () => {
		const load = createCliTokenLoader({ userId: 'jdoe', teamId: 'team-a' }, async () => undefined);

		await expect(load()).rejects.toMatchObject({ kind: 'unauthorized' });
	});
});

describe('CliTokenState', () => {
	it('keeps the reason when the backend refuses to create the token', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const state = new CliTokenState(async () => {
			throw new DataSourceError('server', 'GET /api/token/team: Could not create the token.', {
				status: 200
			});
		});

		expect(await state.request()).toBeUndefined();
		expect(state.status).toEqual({
			kind: 'failed',
			message: 'GET /api/token/team: Could not create the token.'
		});
	});

	it('has no reason for a server error, which may pass', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const state = new CliTokenState(async () => {
			throw new DataSourceError('server', 'GET /api/token/team: HTTP 500', { status: 500 });
		});

		await state.request();
		expect(state.status).toEqual({ kind: 'failed', message: undefined });
	});

	it('has no reason when the request itself failed, so it can be tried again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const state = new CliTokenState(async () => {
			throw new DataSourceError('network', 'GET /api/token/team: no response');
		});

		await state.request();
		expect(state.status).toEqual({ kind: 'failed', message: undefined });
	});
});
