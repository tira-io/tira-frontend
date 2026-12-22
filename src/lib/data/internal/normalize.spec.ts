import { describe, expect, it } from 'vitest';
import { httpUrlOrUndefined } from './normalize.ts';

describe('httpUrlOrUndefined', () => {
	it.each([undefined, '', '/path', 'javascript:alert(1)', 'mailto:a@b.test'])(
		'drops %s',
		(value) => {
			expect(httpUrlOrUndefined(value)).toBeUndefined();
		}
	);

	it.each([
		['https://www.tira.io/g/tira_vm_mr-fosdick', 'https://forum.tira.io/g/tira_vm_mr-fosdick'],
		['http://tira.io/t/x/1?page=2#post_3', 'https://forum.tira.io/t/x/1?page=2#post_3'],
		// No host, but a path that looks like one: it must not lead elsewhere.
		['https://www.tira.io//evil.test/x', 'https://forum.tira.io//evil.test/x']
	])('leads %s to the current host of TIRA', (value, expected) => {
		expect(httpUrlOrUndefined(value)).toBe(expected);
	});

	it.each([
		'https://archive.tira.io/task/x',
		'https://docs.tira.io/',
		'https://www.tira.io.evil.test/g/x',
		'https://example.test/?u=https://www.tira.io/g/x'
	])('keeps %s', (value) => {
		expect(httpUrlOrUndefined(value)).toBe(value);
	});
});
