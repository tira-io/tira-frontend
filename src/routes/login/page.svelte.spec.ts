import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { GUEST } from '#lib/data/session-service.ts';
import LoginPage from './+page.svelte';

const { session, router } = vi.hoisted(() => ({
	session: { refresh: vi.fn(), startLogin: vi.fn() },
	router: { goto: vi.fn(), page: { url: new URL('http://localhost/login?next=/tasks') } }
}));
vi.mock('$app/navigation', () => ({ goto: router.goto }));
vi.mock('$app/state', () => ({ page: router.page }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock('#lib/data/index.ts', () => import('#lib/data/session-service.ts'));
vi.mock('#lib/session/session.svelte.ts', () => ({ session }));

beforeEach(() => {
	sessionStorage.clear();
	router.goto.mockReset().mockResolvedValue(undefined);
	session.refresh.mockReset().mockResolvedValue(GUEST);
	session.startLogin.mockReset();
});

// The tests run on localhost, like a development server.
describe('sign-in page', () => {
	it('explains on localhost why the remote sign-in does not work, and stays', async () => {
		session.startLogin.mockResolvedValue('https://www.tira.io/login');

		await render(LoginPage);

		const hint = page.getByRole('alert');
		await expect.element(hint).toHaveTextContent('Signing in does not work on localhost');
		await expect.element(hint).toHaveTextContent('www.tira.io');
		await expect.element(hint).toHaveTextContent('TIRA_DATA_SOURCE=file');
		expect(router.goto).not.toHaveBeenCalled();
		expect(sessionStorage.length).toBe(0);
	});

	it('goes on at once for a user whose session was taken over by hand', async () => {
		session.refresh.mockResolvedValue({ kind: 'user' });

		await render(LoginPage);

		await expect.poll(() => router.goto.mock.calls[0]?.[0]).toBe('/tasks');
		expect(session.startLogin).not.toHaveBeenCalled();
	});
});
