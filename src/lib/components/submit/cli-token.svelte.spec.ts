import { describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '#lib/data/errors.ts';
import { CliTokenState } from './cli-token.svelte.ts';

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
