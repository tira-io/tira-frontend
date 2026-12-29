import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { DataSourceError } from '#lib/data/errors.ts';
import { GUEST } from '#lib/data/session-service.ts';
import { rememberLogin } from '#lib/session/pending-login.ts';
import LoginPage from './+page.svelte';

const { session, router } = vi.hoisted(() => ({
	session: {
		refresh: vi.fn(),
		loginProviders: vi.fn(),
		startLogin: vi.fn(),
		completeLogin: vi.fn(),
		loginHref: (next: string) => `/login?next=${next}`
	},
	router: { goto: vi.fn(), page: { url: new URL('http://localhost/login?next=/tasks') } }
}));
vi.mock('$app/navigation', () => ({ goto: router.goto }));
vi.mock('$app/state', () => ({ page: router.page }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock('#lib/data/index.ts', async () => ({
	...(await import('#lib/data/session-service.ts')),
	...(await import('#lib/data/errors.ts'))
}));
vi.mock('#lib/session/session.svelte.ts', () => ({ session }));

beforeEach(() => {
	sessionStorage.clear();
	router.goto.mockReset().mockResolvedValue(undefined);
	session.refresh.mockReset().mockResolvedValue(GUEST);
	router.page.url = new URL('http://localhost/login?next=/tasks');
	session.loginProviders.mockReset().mockResolvedValue([{ id: 'discourse', name: 'Discourse' }]);
	session.startLogin.mockReset().mockResolvedValue('https://api.tira.io/auth/discourse/login');
	session.completeLogin.mockReset().mockResolvedValue({ kind: 'user' });
});

// The tests run on localhost, like a development server.
describe('sign-in page', () => {
	it('explains on localhost why the remote sign-in does not work, and stays', async () => {
		await render(LoginPage);

		const hint = page.getByRole('alert');
		await expect.element(hint).toMatchTextContent('Signing in does not work on localhost');
		await expect.element(hint).toMatchTextContent('api.tira.io');
		await expect.element(hint).toMatchTextContent('TIRA_DATA_SOURCE=file');
		expect(router.goto).not.toHaveBeenCalled();
		expect(sessionStorage.length).toBe(0);
	});

	it('goes on at once for a user whose session was taken over by hand', async () => {
		session.refresh.mockResolvedValue({ kind: 'user' });

		await render(LoginPage);

		await expect.poll(() => router.goto.mock.calls[0]?.[0]).toBe('/tasks');
		expect(session.startLogin).not.toHaveBeenCalled();
	});

	it('lets the user choose if there are several ways to sign in', async () => {
		session.loginProviders.mockResolvedValue([
			{ id: 'discourse', name: 'Discourse' },
			{ id: 'github', name: 'Github' }
		]);
		session.startLogin.mockResolvedValue(undefined);

		await render(LoginPage);
		await page.getByRole('button', { name: 'Sign in with Github' }).click();

		expect(session.startLogin).toHaveBeenCalledWith('github', expect.any(String));
		await expect.poll(() => router.goto.mock.calls[0]?.[0]).toBe('/tasks');
	});

	it('says if there is no way to sign in', async () => {
		session.loginProviders.mockResolvedValue([]);
		await render(LoginPage);
		await expect.element(page.getByRole('alert')).toMatchTextContent('offers no way to sign in');
	});
});

describe('returning to the sign-in page', () => {
	beforeEach(() => {
		rememberLogin({ state: 's1', returnTo: '/datasets?q=x' });
		router.page.url = new URL('http://localhost/login?code=c1&state=s1');
	});

	it('signs in and opens the page the user came from', async () => {
		await render(LoginPage);

		await expect
			.poll(() => router.goto.mock.calls)
			.toEqual([['/datasets?q=x', { replaceState: true }]]);
		expect(session.completeLogin).toHaveBeenCalledExactlyOnceWith('c1');
	});

	it('refuses a sign-in that this tab has not started', async () => {
		router.page.url = new URL('http://localhost/login?code=c1&state=other');

		await render(LoginPage);

		await expect.element(page.getByRole('alert')).toMatchTextContent('You are not signed in yet');
		expect(session.completeLogin).not.toHaveBeenCalled();
		// The code leaves the address.
		expect(router.goto.mock.calls).toEqual([['/login?next=/', { replaceState: true }]]);
	});

	it('offers to sign in again if the code has expired, and then returns to the same page', async () => {
		session.completeLogin.mockRejectedValue(new DataSourceError('unauthorized', 'expired'));
		session.startLogin.mockResolvedValue(undefined);

		await render(LoginPage);
		await page.getByRole('button', { name: 'Sign in again' }).click();

		await expect.poll(() => router.goto.mock.calls.at(-1)?.[0]).toBe('/datasets?q=x');
		expect(session.completeLogin).toHaveBeenCalledOnce();
	});
});
