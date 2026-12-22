import { describe, expect, it } from 'vitest';
import { unreachableSignInHost } from './local-sign-in.ts';

describe('unreachableSignInHost', () => {
	it.each([
		['http://localhost:5173/login'],
		['http://127.0.0.1:4173/login'],
		['http://[::1]:5173/login']
	])('is the remote sign-in for the local page %s', (page) => {
		expect(unreachableSignInHost('https://www.tira.io/login', page)).toBe('www.tira.io');
	});

	it.each([
		['a deployed page', 'https://www.tira.io/login', 'https://beta.tira.io/login'],
		['a local backend', 'https://127.0.0.1:8080/login', 'http://localhost:5173/login'],
		['a path of the page itself', '/v1/auth/login?next=/', 'http://localhost:5173/login']
	])('is undefined for %s', (_, signIn, page) => {
		expect(unreachableSignInHost(signIn, page)).toBeUndefined();
	});
});
