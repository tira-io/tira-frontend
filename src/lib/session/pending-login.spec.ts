import { describe, expect, it } from 'vitest';
import { memoryStorage } from '#lib/data/internal/testing.ts';
import { rememberLogin, takeReturnPage } from './pending-login.ts';

describe('a pending sign-in', () => {
	it('leads back to the page it was started from, once', () => {
		const storage = memoryStorage();
		rememberLogin({ state: 's1', returnTo: '/tasks/t?a=b' }, storage);

		expect(takeReturnPage('s1', storage)).toBe('/tasks/t?a=b');
		expect(takeReturnPage('s1', storage)).toBeUndefined();
	});

	it.each(['other', '', null])('is not accepted with the state %j', (state) => {
		const storage = memoryStorage();
		rememberLogin({ state: 's1', returnTo: '/tasks' }, storage);
		expect(takeReturnPage(state, storage)).toBeUndefined();
	});

	it('is not accepted if this tab has not started one', () => {
		const storage = memoryStorage();
		expect(takeReturnPage('s1', storage)).toBeUndefined();
		expect(takeReturnPage(null, storage)).toBeUndefined();
		storage().setItem('tira-pending-login', '{broken');
		expect(takeReturnPage('s1', storage)).toBeUndefined();
	});

	it('never leads to another site', () => {
		const storage = memoryStorage();
		rememberLogin({ state: 's1', returnTo: '//evil.test/x' }, storage);
		expect(takeReturnPage('s1', storage)).toBe('/');
	});

	it('cannot be started where storage is blocked, because it could not be completed', () => {
		const blocked = () => {
			throw new Error('blocked');
		};
		expect(() => rememberLogin({ state: 's1', returnTo: '/' }, blocked)).toThrow('blocked');
		expect(takeReturnPage('s1', blocked)).toBeUndefined();
	});
});
