import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignedInUser, Viewer } from '#lib/data/session-service.ts';
import { GUEST } from '#lib/data/session-service.ts';
import { SessionState } from './session.svelte.ts';

const { service } = vi.hoisted(() => ({
	service: { getViewer: vi.fn(), completeLogin: vi.fn(), logout: vi.fn() }
}));
vi.mock('#lib/data/index.ts', async () => ({
	...(await import('#lib/data/session-service.ts')),
	getSessionService: async () => service
}));

/** A new object each time, like an adapter's answer. */
const user = (rest: Partial<SignedInUser> = {}): Viewer => ({
	kind: 'user',
	username: 'jo',
	admin: false,
	teams: [],
	organizerOf: [],
	...rest
});

let session: SessionState;
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.spyOn(console, 'error').mockImplementation(() => {});
	service.getViewer.mockReset().mockImplementation(async () => user());
	service.completeLogin.mockReset().mockResolvedValue(undefined);
	service.logout.mockReset().mockResolvedValue(undefined);
	session = new SessionState();
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

/** The user comes back after a while. */
async function comeBack() {
	vi.setSystemTime(Date.now() + 10_000);
	session.recheck();
	await session.refresh();
}

describe('session', () => {
	it('notices a sign-out in another application when the user comes back', async () => {
		await session.refresh();
		service.getViewer.mockResolvedValue(GUEST);

		await comeBack();

		expect(session.viewer).toEqual(GUEST);
	});

	it('keeps the viewer object while nothing changed, so pages do not load again', async () => {
		await session.refresh();
		const before = session.viewer;

		await comeBack();
		expect(service.getViewer).toHaveBeenCalledTimes(2);
		expect(session.viewer).toBe(before);

		service.getViewer.mockResolvedValue(user({ admin: true }));
		await comeBack();
		expect(session.viewer).toEqual(user({ admin: true }));
	});

	it('checks once when the tab is shown and focused at the same time', async () => {
		await session.refresh();
		vi.setSystemTime(Date.now() + 10_000);

		session.recheck();
		await session.refresh();
		session.recheck();

		expect(service.getViewer).toHaveBeenCalledTimes(2);
	});

	it('does not sign the user out when a check fails', async () => {
		service.getViewer.mockRejectedValueOnce(new Error('offline'));
		await session.refresh();
		expect(session.viewer).toEqual(GUEST);

		await session.refresh();
		service.getViewer.mockRejectedValueOnce(new Error('offline'));
		await comeBack();
		expect(session.viewer).toEqual(user());
	});

	it('stays signed out when an older check answers after signing out', async () => {
		await session.refresh();
		let answer: (viewer: Viewer) => void = () => {};
		service.getViewer.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		const check = session.refresh();

		await session.logout();
		answer(user());
		await check;

		expect(session.viewer).toEqual(GUEST);
	});

	it('knows the user after signing in, whatever an older check answers', async () => {
		let answer: (viewer: Viewer) => void = () => {};
		service.getViewer.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		void session.refresh();

		const signedIn = session.completeLogin('c1');
		answer(GUEST);

		expect(await signedIn).toEqual(user());
		expect(session.viewer).toEqual(user());
		expect(service.completeLogin).toHaveBeenCalledWith('c1');
	});

	it('reports a failed sign-out only if the user is still signed in', async () => {
		await session.refresh();
		service.logout.mockRejectedValue(new Error('refused'));
		await expect(session.logout()).rejects.toThrow('refused');
		expect(session.viewer).toEqual(user());

		service.getViewer.mockResolvedValue(GUEST);
		await session.logout();
		expect(session.viewer).toEqual(GUEST);
	});
});
