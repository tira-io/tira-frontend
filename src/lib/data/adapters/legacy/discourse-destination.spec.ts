import { describe, expect, it } from 'vitest';
import {
	destinationCookie,
	expiredDestinationCookie,
	sharedDomain
} from './discourse-destination.ts';

describe('destinationCookie', () => {
	it('names the path when the frontend is served by Discourse itself', () => {
		expect(
			destinationCookie(
				'/claim?x=1',
				'https://www.tira.io/login?next=%2Fclaim',
				'https://www.tira.io/login'
			)
		).toBe('destination_url=%2Fclaim%3Fx%3D1; Path=/; Max-Age=600; SameSite=Lax; Secure');
	});

	it('names the absolute URL for the shared parent domain of two hosts of one site', () => {
		expect(
			destinationCookie('/tasks/t', 'https://app.tira.io/login', 'https://forum.tira.io/login')
		).toBe(
			'destination_url=https%3A%2F%2Fapp.tira.io%2Ftasks%2Ft; Path=/; Max-Age=600; SameSite=Lax; Domain=tira.io; Secure'
		);
	});

	it('sets none where Discourse could not read it', () => {
		expect(
			destinationCookie('/tasks', 'http://localhost:5173/login', 'https://forum.tira.io/login')
		).toBeUndefined();
		expect(destinationCookie('/tasks', 'not a url', 'https://forum.tira.io/login')).toBeUndefined();
	});

	it('only ever returns to a path of this site', () => {
		expect(
			destinationCookie('//evil.example/x', 'https://www.tira.io/', 'https://www.tira.io/login')
		).toContain('destination_url=%2F;');
	});

	it('is removed with the same domain it was set for', () => {
		expect(expiredDestinationCookie('https://app.tira.io/', 'https://forum.tira.io/login')).toBe(
			'destination_url=; Path=/; Max-Age=0; SameSite=Lax; Domain=tira.io; Secure'
		);
		expect(
			expiredDestinationCookie('http://localhost:5173/', 'https://forum.tira.io/login')
		).toBeUndefined();
	});
});

describe('sharedDomain', () => {
	it.each([
		['app.tira.io', 'forum.tira.io', 'tira.io'],
		['a.b.tira.io', 'FORUM.tira.io', 'tira.io'],
		['tira.io', 'forum.tira.io', 'tira.io'],
		['tira.io', 'webis.de', undefined],
		['localhost', 'forum.tira.io', undefined],
		['foo.io', 'tira.io', undefined],
		['127.0.0.1', '127.0.0.1', undefined]
	])('of %s and %s is %s', (a, b, expected) => {
		expect(sharedDomain(a, b)).toBe(expected);
	});
});
