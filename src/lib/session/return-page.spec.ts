import { describe, expect, it } from 'vitest';
import { forgetReturnPage, rememberedReturnPage, rememberReturnPage } from './return-page.ts';

function memory() {
	const items = new Map<string, string>();
	const storage = {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	};
	return () => storage;
}

describe('return page', () => {
	it('is remembered until it is forgotten', () => {
		const storage = memory();
		expect(rememberedReturnPage(storage)).toBeUndefined();

		rememberReturnPage('/tasks/t?a=b', storage);
		expect(rememberedReturnPage(storage)).toBe('/tasks/t?a=b');

		forgetReturnPage(storage);
		expect(rememberedReturnPage(storage)).toBeUndefined();
	});

	it('is always a path of this site', () => {
		const storage = memory();
		rememberReturnPage('//evil.test/x', storage);
		expect(rememberedReturnPage(storage)).toBe('/');
	});

	it('is optional where storage is blocked', () => {
		const blocked = () => {
			throw new Error('blocked');
		};
		expect(() => rememberReturnPage('/tasks', blocked)).not.toThrow();
		expect(rememberedReturnPage(blocked)).toBeUndefined();
		expect(() => forgetReturnPage(blocked)).not.toThrow();
	});
});
