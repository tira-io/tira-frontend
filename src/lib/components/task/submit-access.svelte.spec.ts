import { describe, expect, it, vi } from 'vitest';
import { DataSourceError } from '#lib/data/errors.ts';
import type { SignedInUser, SubmissionService, SubmitAccess } from '#lib/data/index.ts';
import { GUEST } from '#lib/data/session-service.ts';
import { createSubmitAccessLoader, SubmitAccessState } from './submit-access.svelte.ts';

const USER: SignedInUser = {
	kind: 'user',
	username: 'jonas',
	admin: false,
	teams: [],
	organizerOf: []
};
const TEAMS: SubmitAccess = { kind: 'teams', userId: 'jonas', teamIds: ['team-a'] };

function submissions(getSubmitAccess: SubmissionService['getSubmitAccess']) {
	return vi.fn(async () => ({ getSubmitAccess }) as unknown as SubmissionService);
}

describe('createSubmitAccessLoader', () => {
	it('asks nothing for a guest', async () => {
		const service = submissions(vi.fn());
		const load = createSubmitAccessLoader({ submissions: service });

		expect(await load('t', GUEST)).toEqual({ kind: 'signed-out' });
		expect(service).not.toHaveBeenCalled();
	});

	it('asks the backend for a signed-in user', async () => {
		const load = createSubmitAccessLoader({ submissions: submissions(async () => TEAMS) });

		expect(await load('t', USER)).toEqual(TEAMS);
	});

	it('treats an ended session as signed out and refreshes the session', async () => {
		const onsignedout = vi.fn();
		const load = createSubmitAccessLoader({
			onsignedout,
			submissions: submissions(async () => {
				throw new DataSourceError('unauthorized', 'GET /api/role: HTTP 401');
			})
		});

		expect(await load('t', USER)).toEqual({ kind: 'signed-out' });
		expect(onsignedout).toHaveBeenCalledOnce();
	});
});

describe('SubmitAccessState', () => {
	it('keeps the answer of the latest call only', async () => {
		let resolveFirst: (access: SubmitAccess) => void = () => {};
		const load = vi
			.fn()
			.mockReturnValueOnce(new Promise<SubmitAccess>((resolve) => (resolveFirst = resolve)))
			.mockResolvedValueOnce({ kind: 'signed-out' });
		const state = new SubmitAccessState(load);

		const first = state.load('t', USER);
		await state.load('t', GUEST);
		resolveFirst(TEAMS);
		await first;

		expect(state.status).toEqual({ kind: 'signed-out' });
	});

	it('fails visibly and tries again on retry', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const load = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(TEAMS);
		const state = new SubmitAccessState(load);

		await state.load('t', USER);
		expect(state.status).toEqual({ kind: 'failed' });

		await state.retry();
		expect(state.status).toEqual(TEAMS);
		expect(load).toHaveBeenLastCalledWith('t', USER);
	});

	it('counts what was submitted without checking the access again', () => {
		const load = vi.fn();
		const state = new SubmitAccessState(load);

		state.submitted();
		state.submitted();

		expect(state.submissionCount).toBe(2);
		expect(load).not.toHaveBeenCalled();
	});
});
