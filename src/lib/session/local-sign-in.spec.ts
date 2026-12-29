import { describe, expect, it } from 'vitest';
import { unreachableSignInHost } from './local-sign-in.ts';

describe('unreachableSignInHost', () => {
	it.each([
		['http://localhost:5173/login'],
		['http://127.0.0.1:4173/login'],
		['http://[::1]:5173/login']
	])('is the remote sign-in for the local page %s', (page) => {
		expect(unreachableSignInHost('https://api.tira.io/auth/discourse/login', page)).toBe(
			'api.tira.io'
		);
	});

	it.each([
		['a deployed page', 'https://api.tira.io/auth/discourse/login', 'https://www.tira.io/login'],
		['a local backend', 'https://127.0.0.1:8080/auth/x/login', 'http://localhost:5173/login'],
		['a path of the page itself', '/auth/x/login?state=s', 'http://localhost:5173/login']
	])('is undefined for %s', (_, signIn, page) => {
		expect(unreachableSignInHost(signIn, page)).toBeUndefined();
	});
});
